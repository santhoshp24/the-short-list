"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Answer } from "@/components/check/Answer";
import { MAX_MESSAGE } from "@/lib/check/input";
import type { CheckSource } from "@/lib/check/sources";
import { createSseParser } from "@/lib/check/sse";

export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; sources: CheckSource[] };

export function CheckChat({
  conversationId,
  initialMessages,
  prefill = "",
}: {
  conversationId: string | null;
  initialMessages: ChatMessage[];
  prefill?: string;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState(prefill);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const convId = useRef(conversationId);
  const bottom = useRef<HTMLDivElement>(null);
  const busy = streaming !== null;

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy]);

  async function send() {
    const message = draft.trim();
    if (!message || busy) return;
    setError(null);
    setDraft("");
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: message, sources: [] }]);
    setStreaming("");
    let text = "";
    let finished = false;
    let succeeded = false;
    const fail = (msg: string) => {
      setError(msg);
      setDraft(message);
    };
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convId.current, message }),
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        fail(body.error ?? "The check couldn't start. Try again.");
        return;
      }
      const push = createSseParser((type, data) => {
        if (type === "meta" && !convId.current) {
          convId.current = data.conversationId;
          window.history.replaceState(null, "", `/check?c=${data.conversationId}`);
        } else if (type === "text") {
          text += data.delta;
          setStreaming(text);
        } else if (type === "done") {
          finished = true;
          succeeded = true;
          setMessages((m) => [...m, { id: data.messageId, role: "assistant", content: text, sources: data.sources ?? [] }]);
        } else if (type === "error") {
          finished = true;
          fail(data.message);
        }
      });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        push(value);
      }
      if (!finished) fail("The connection dropped before the check finished. Try again.");
    } catch {
      fail("The connection dropped before the check finished. Try again.");
    } finally {
      setStreaming(null);
      // Refresh the history list. Skipped after a failure so the error and the restored text stay on screen.
      if (succeeded) router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:min-h-[60vh]">
      {messages.length === 0 && !busy && (
        <div className="rounded-2xl bg-surface p-6 ring-1 ring-line">
          <h2 className="font-display text-2xl font-extrabold">Check a claim</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            Paste a statement or headline — a debt figure, a growth rate, a jobs number. It is checked against official sources only: MoSPI,
            RBI, Union and state budgets, CAG and PIB, with a verdict and links.
          </p>
        </div>
      )}
      {messages.map((m) =>
        m.role === "user" ? (
          <div key={m.id} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-4 py-3 text-[15px] text-white">
            {m.content}
          </div>
        ) : (
          <div key={m.id} className="rounded-2xl rounded-bl-md bg-surface p-5 ring-1 ring-line">
            <Answer content={m.content} sources={m.sources} />
          </div>
        ),
      )}
      {busy && (
        <div className="rounded-2xl rounded-bl-md bg-surface p-5 ring-1 ring-line" aria-live="polite">
          {streaming ? (
            <Answer content={streaming} sources={[]} />
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted">
              <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              Checking official sources… this can take a minute.
            </p>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-rose/30 px-4 py-3 text-sm font-medium text-ink">
          {error} Your text is back in the box.
        </p>
      )}
      <div ref={bottom} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="sticky bottom-3 mt-auto flex flex-col gap-2 rounded-2xl bg-surface p-3 shadow-md ring-1 ring-line"
      >
        <label htmlFor="claim" className="sr-only">
          Claim to check
        </label>
        <textarea
          id="claim"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              send();
            }
          }}
          rows={3}
          maxLength={MAX_MESSAGE}
          placeholder={messages.length ? "Ask a follow-up…" : "Paste a claim or headline…"}
          className="w-full resize-y rounded-xl bg-soft px-3 py-2 text-[15px] outline-none placeholder:text-muted focus:ring-2 focus:ring-primary-2"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted">Official sources only<span className="hidden sm:inline"> · Ctrl+Enter to send</span></span>
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            aria-busy={busy}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition hover:bg-primary-2 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
            {busy ? "Checking…" : "Check"}
          </button>
        </div>
      </form>
    </div>
  );
}
