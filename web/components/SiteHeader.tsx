import Link from "next/link";
import { Suspense } from "react";
import { SearchBox } from "@/components/SearchBox";
import { Icon } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";
import { TopicTabs } from "@/components/TopicTabs";
import { todayIST } from "@/lib/time";
import { ICONS } from "@/lib/topics";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:gap-x-6 sm:px-8">
        <Link href="/" className="flex flex-col leading-tight transition active:scale-[0.98]">
          <span className="font-display text-2xl font-extrabold tracking-tight">
            The Short List<span className="text-yellow">.</span>
          </span>
          <span className="text-[13px] text-muted">{todayIST()}</span>
        </Link>
        <Suspense fallback={<div className="h-11 min-w-[200px] flex-1 rounded-xl bg-soft" />}>
          <SearchBox />
        </Suspense>
        <Link
          href="/check"
          aria-label="Fact-check"
          className="inline-flex h-11 w-11 items-center justify-center gap-2 rounded-xl bg-green/40 text-sm font-semibold transition hover:bg-green/60 active:scale-[0.97] sm:w-auto sm:px-4"
        >
          <Icon d={ICONS.target} size={16} />
          <span className="hidden sm:inline">Fact-check</span>
        </Link>
        <form action="/auth/signout" method="post">
          <SubmitButton pendingLabel="Signing out…" className="h-11 rounded-xl bg-soft px-3 text-sm font-semibold hover:bg-line sm:px-4">
            Sign out
          </SubmitButton>
        </form>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-8">
        <TopicTabs />
      </div>
    </header>
  );
}
