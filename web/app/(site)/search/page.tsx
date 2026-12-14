import { SectionHeader } from "@/components/SectionHeader";
import { StoryCard } from "@/components/StoryCard";
import { searchStories } from "@/lib/queries";
import { normalizeQuery } from "@/lib/search";
import { requireUser } from "@/lib/supabase/server";
import { ICONS } from "@/lib/topics";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const q = normalizeQuery((await searchParams).q);
  const results = q ? await searchStories(q) : [];
  const now = new Date();
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-8">
      <SectionHeader
        title={q ? `Results for “${q}”` : "Search"}
        icon={ICONS.search}
        accent="#88C0D0"
        subtitle={q ? `${results.length === 30 ? "30+" : results.length} ${results.length === 1 ? "story" : "stories"} · newest first` : "Type at least two letters in the search box above"}
      />
      {q && results.length === 0 && (
        <p className="rounded-2xl bg-surface p-8 text-center text-muted ring-1 ring-line">
          No headlines match. Try a shorter or different word.
        </p>
      )}
      {results.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
          {results.map((s) => (
            <StoryCard key={s.id} story={s} now={now} />
          ))}
        </div>
      )}
    </main>
  );
}
