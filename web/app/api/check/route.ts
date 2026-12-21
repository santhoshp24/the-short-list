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

/** Users with a check in progress on this server instance: one at a time each. */
const inFlight = new Set<string>();

const json = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: NextRequest) {
  const sb = await createServerSupabase();
  const { data: auth } = await sb.auth.getUser();
  const user = auth.user;
  if (!user || !isAllowedEmail(user.email, allowedEmail())) return json(401, "Sign in required");

  const input = parseCheckBody(await request.json().catch(() => null));
  if ("error" in input) return json(400, input.error);
  if (inFlight.has(user.id)) return json(409, "A check is already running");
  inFlight.add(user.id);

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
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (type: CheckEvent, data: unknown) => controller.enqueue(encoder.encode(encodeEvent(type, data)));
      try {
        send("meta", { conversationId });
        const params = buildCheckRequest(history, input.message, checkModel());
        const result = await runCheck(anthropicStream, params, (delta) => send("text", { delta }));
        const { verdicts } = parseVerdicts(result.text);
        const sources = collectSources(result.content);
        const messageId = await addMessage(sb, { conversationId, userId: user.id, role: "assistant", content: result.text, verdicts, sources });
        send("done", { messageId, verdicts, sources });
      } catch (err) {
        console.error("fact-check failed:", err instanceof Error ? err.name : "unknown error");
        send("error", { message: "The check couldn't finish. Try again in a moment." });
      } finally {
        inFlight.delete(user.id);
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
