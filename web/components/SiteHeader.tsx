import Link from "next/link";
import { Suspense } from "react";
import { SearchBox } from "@/components/SearchBox";
import { SubmitButton } from "@/components/SubmitButton";
import { TopicTabs } from "@/components/TopicTabs";
import { todayIST } from "@/lib/time";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-8">
        <Link href="/" className="flex flex-col leading-tight transition active:scale-[0.98]">
          <span className="font-display text-2xl font-extrabold tracking-tight">
            The Short List<span className="text-yellow">.</span>
          </span>
          <span className="text-[13px] text-muted">{todayIST()}</span>
        </Link>
        <Suspense fallback={<div className="h-11 min-w-[200px] flex-1 rounded-xl bg-soft" />}>
          <SearchBox />
        </Suspense>
        <form action="/auth/signout" method="post">
          <SubmitButton pendingLabel="Signing out…" className="h-11 rounded-xl bg-soft px-4 text-sm font-semibold hover:bg-line">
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
