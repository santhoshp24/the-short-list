import Link from "next/link";
import { deleteCheck } from "@/app/(site)/check/actions";
import { SubmitButton } from "@/components/SubmitButton";
import type { ConversationSummary } from "@/lib/check/store";
import { timeAgoIST } from "@/lib/time";

function List({ items, activeId }: { items: ConversationSummary[]; activeId: string | null }) {
  const now = new Date();
  if (items.length === 0) return <p className="px-2 py-3 text-sm text-muted">Your checks will appear here.</p>;
  return (
    <ul className="flex flex-col gap-1">
      {items.map((c) => (
        <li key={c.id} className={`group flex items-center gap-1 rounded-xl ${c.id === activeId ? "bg-soft" : "hover:bg-soft/70"}`}>
          <Link href={`/check?c=${c.id}`} className="min-w-0 flex-1 px-3 py-2 transition active:scale-[0.99]">
            <span className="line-clamp-2 text-sm font-medium leading-snug">{c.title}</span>
            <span className="text-xs text-muted">{timeAgoIST(new Date(c.updatedAt), now)}</span>
          </Link>
          <form action={deleteCheck}>
            <input type="hidden" name="id" value={c.id} />
            <SubmitButton pendingLabel="" className="mr-1 h-8 w-8 rounded-lg text-muted hover:bg-line hover:text-ink" aria-label={`Delete “${c.title}”`}>
              ×
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}

/** Past checks: a sidebar on wide screens, a collapsible panel on phones. */
export function History({ items, activeId }: { items: ConversationSummary[]; activeId: string | null }) {
  const newCheck = (
    <Link href="/check" className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary-2 active:scale-[0.97]">
      + New check
    </Link>
  );
  return (
    <>
      <details className="rounded-2xl bg-surface p-3 ring-1 ring-line lg:hidden">
        <summary className="cursor-pointer list-none px-1 text-sm font-semibold">Past checks ({items.length})</summary>
        <div className="mt-2 flex flex-col gap-2">
          {newCheck}
          <List items={items} activeId={activeId} />
        </div>
      </details>
      <aside className="hidden flex-col gap-3 self-start rounded-2xl bg-surface p-3 ring-1 ring-line lg:sticky lg:top-36 lg:flex">
        {newCheck}
        <p className="px-2 pt-1 text-xs font-bold uppercase tracking-wide text-muted">Past checks</p>
        <List items={items} activeId={activeId} />
      </aside>
    </>
  );
}
