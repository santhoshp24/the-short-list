"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { ICONS } from "@/lib/topics";

const CLEAR = "M6 6l12 12M18 6L6 18";

export function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(params.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  return (
    <form
      role="search"
      action="/search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        if (q.length < 2) return;
        input.current?.blur();
        startTransition(() => router.push(`/search?q=${encodeURIComponent(q)}`));
      }}
      className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-transparent bg-soft pl-3 pr-1.5 text-muted transition-colors focus-within:border-primary/50 focus-within:bg-surface focus-within:shadow-[0_0_0_3px_rgba(76,111,153,0.12)]"
    >
      {pending ? (
        <span aria-hidden="true" className="h-[18px] w-[18px] shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        <Icon d={ICONS.search} size={18} className="shrink-0" />
      )}
      <input
        ref={input}
        type="search"
        name="q"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search headlines"
        aria-label="Search headlines"
        maxLength={100}
        enterKeyHint="search"
        className="search-input h-full w-full min-w-0 bg-transparent text-[15px] text-ink placeholder:text-muted"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setValue("");
            input.current?.focus();
          }}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-soft hover:text-ink active:scale-90"
        >
          <Icon d={CLEAR} size={16} />
        </button>
      )}
    </form>
  );
}
