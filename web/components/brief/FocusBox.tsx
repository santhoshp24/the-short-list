"use client";

import { useActionState } from "react";
import type { FocusState } from "@/app/(site)/brief/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { DEFAULT_FOCUS, FOCUS_MAX } from "@/lib/brief/focus";

type Action = (previous: FocusState, data: FormData) => Promise<FocusState>;

export function FocusBox({ focus, action }: { focus: string; action: Action }) {
  const [state, submit] = useActionState<FocusState, FormData>(action, { focus, status: "idle" });
  return (
    <section id="focus" className="grid scroll-mt-48 items-start gap-6 rounded-2xl bg-surface p-6 ring-1 ring-line md:grid-cols-[1fr_1.6fr]">
      <div>
        <h2 className="font-display text-xl font-extrabold tracking-tight">
          <label htmlFor="focus-text">What this brief looks for</label>
        </h2>
        <p className="mt-1 text-sm text-muted">
          Edit this any time, and the next edition follows it. It is stored in your private database. Empty the box to go back to the original text.
        </p>
      </div>
      <form action={submit} className="flex flex-col gap-3">
        <textarea
          id="focus-text"
          name="focus"
          key={state.focus}
          defaultValue={state.focus || DEFAULT_FOCUS}
          maxLength={FOCUS_MAX}
          rows={4}
          className="w-full resize-y rounded-xl bg-soft px-3.5 py-3 text-base leading-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
        <div className="flex items-center gap-4">
          <SubmitButton pendingLabel="Saving…" className="h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90">
            Save
          </SubmitButton>
          <p role="status" className="text-sm font-semibold">
            {state.status === "saved" && "Saved. The next edition uses it."}
            {state.status === "failed" && "Not saved. Try again in a minute."}
          </p>
        </div>
      </form>
    </section>
  );
}
