/** Grey placeholders shown while a page loads, so a click always gets an instant response. */
export function CardSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex animate-pulse flex-col gap-3 overflow-hidden rounded-2xl bg-surface p-5 ring-1 ring-line">
          <div className="h-5 w-28 rounded-full bg-soft" />
          <div className="h-5 w-full rounded bg-soft" />
          <div className="h-5 w-4/5 rounded bg-soft" />
          <div className="h-4 w-3/5 rounded bg-soft" />
          <div className="mt-4 h-3 w-2/5 rounded bg-soft" />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton({ lead = false }: { lead?: boolean }) {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-8" aria-busy="true" aria-label="Loading">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 animate-pulse rounded-xl bg-line" />
        <div className="h-7 w-48 animate-pulse rounded bg-line" />
      </div>
      {lead && <div className="h-72 animate-pulse rounded-3xl bg-line" />}
      <CardSkeletons />
    </main>
  );
}
