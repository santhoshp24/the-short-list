"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { ICONS } from "@/lib/topics";

export function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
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
        startTransition(() => router.push(`/search?q=${encodeURIComponent(q)}`));
      }}
      className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-xl bg-soft px-3 text-muted ring-primary transition focus-within:bg-surface focus-within:ring-2"
    >
      {pending ? (
        <span aria-hidden="true" className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        <Icon d={ICONS.search} size={18} />
      )}
      <input
        type="search"
        name="q"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search headlines"
        aria-label="Search headlines"
        maxLength={100}
        className="w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
      />
    </form>
  );
}
