import { type NextRequest } from "next/server";
import { isAllowedEmail } from "@/lib/auth";
import { anthropicStream, checkModel } from "@/lib/check/client";
import { parseCheckBody, titleFrom } from "@/lib/check/input";
import { buildCheckRequest, type ChatTurn } from "@/lib/check/prompt";
import { runCheck } from "@/lib/check/run";
import { collectSources } from "@/lib/check/sources";
import { encodeEvent, type CheckEvent } from "@/lib/check/sse";
import { addMessage, createConversation, getConversation } from "@/lib/check/store";
import { parseVerdicts } from "@/lib/check/verdict";
import { allowedEmail } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Users with a check in progress on this server instance, and when it started: one at a time each. Best effort only —
 * a second server instance has its own set. A lock older than the platform's time limit is treated as abandoned.
 */
const inFlight = new Map<string, number>();
const LOCK_EXPIRES_MS = 300_000;
/** Stop the agent in time to report back before the platform cuts the request off at 300 s. */
const DEADLINE_MS = 280_000;

const CUT_OFF: Record<string, string> = {
  max_tokens: "\n\n> ⚠️ This answer was cut off because it ran too long. Ask about one claim at a time for a complete check.",
  refusal: "\n\n> ⚠️ The model declined to finish this check.",
};

const json = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: NextRequest) {
  const sb = await createServerSupabase();
  const { data: auth } = await sb.auth.getUser();
  const user = auth.user;
  if (!user || !isAllowedEmail(user.email, allowedEmail())) return json(401, "Sign in required");

  const input = parseCheckBody(await request.json().catch(() => null));
  if ("error" in input) return json(400, input.error);
  const started = inFlight.get(user.id);
  if (started !== undefined && Date.now() - started < LOCK_EXPIRES_MS) return json(409, "A check is already running");
  inFlight.set(user.id, Date.now());

  let history: ChatTurn[] = [];
  let conversationId: string;
  try {
    if (input.conversationId) {
      const conv = await getConversation(sb, input.conversationId);
      if (!conv) {
        inFlight.delete(user.id);
        return json(404, "Conversation not found");
      }
      conversationId = conv.id;
      history = conv.messages.map((m) => ({ role: m.role, content: m.content }));
    } else {
      conversationId = await createConversation(sb, user.id, titleFrom(input.message));
    }
    await addMessage(sb, { conversationId, userId: user.id, role: "user", content: input.message });
  } catch {
    inFlight.delete(user.id);
    return json(500, "Could not save your check. Try again.");
  }

  const encoder = new TextEncoder();
  let browserGone = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      // If the tab closes, keep going and save the answer; just stop writing to the closed stream.
      const send = (type: CheckEvent, data: unknown) => {
        if (browserGone) return;
        try {
          controller.enqueue(encoder.encode(encodeEvent(type, data)));
        } catch {
          browserGone = true;
        }
      };
      const deadline = AbortSignal.timeout(DEADLINE_MS);
      try {
        send("meta", { conversationId });
        const params = buildCheckRequest(history, input.message, checkModel());
        const result = await runCheck(anthropicStream, params, (delta) => send("text", { delta }), { signal: deadline });
        let text = result.text;
        const note = result.stopReason ? CUT_OFF[result.stopReason] : undefined;
        if (note) {
          text += note;
          send("text", { delta: note });
        }
        const { verdicts } = parseVerdicts(text);
        const sources = collectSources(result.content);
        const messageId = await addMessage(sb, { conversationId, userId: user.id, role: "assistant", content: text, verdicts, sources });
        send("done", { messageId, verdicts, sources });
      } catch (err) {
        const name = err instanceof Error ? err.name : "unknown error";
        console.error("fact-check failed:", name);
        const timedOut = deadline.aborted || name === "TimeoutError";
        send("error", {
          message: timedOut
            ? "The check took too long and was stopped. Try a narrower question, such as one claim at a time."
            : "The check couldn't finish. Try again in a moment.",
        });
      } finally {
        inFlight.delete(user.id);
        if (!browserGone) {
          try {
            controller.close();
          } catch {
            // already closed by the browser
          }
        }
      }
    },
    cancel() {
      browserGone = true;
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
