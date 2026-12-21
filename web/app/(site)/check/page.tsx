import { notFound } from "next/navigation";
import { CheckChat } from "@/components/check/CheckChat";
import { History } from "@/components/check/History";
import { SectionHeader } from "@/components/SectionHeader";
import { getConversation, listConversations } from "@/lib/check/store";
import { getStory } from "@/lib/queries";
import { createServerSupabase, requireUser } from "@/lib/supabase/server";
import { ICONS } from "@/lib/topics";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CheckPage({ searchParams }: { searchParams: Promise<{ c?: string; story?: string }> }) {
  await requireUser();
  const { c, story } = await searchParams;
  const sb = await createServerSupabase();
  const [history, conversation] = await Promise.all([
    listConversations(sb),
    c && UUID.test(c) ? getConversation(sb, c) : Promise.resolve(null),
  ]);
  if (c && !conversation) notFound();

  let prefill = "";
  if (!conversation && story && UUID.test(story)) {
    const s = await getStory(story);
    if (s) prefill = [s.headline, s.articles.find((a) => a.snippet)?.snippet].filter(Boolean).join("\n\n");
  }

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-8">
      <SectionHeader title="Fact-check" icon={ICONS.target} accent="#A3BE8C" subtitle="Claims checked against official Indian statistics" />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <History items={history} activeId={conversation?.id ?? null} />
        <CheckChat
          key={conversation?.id ?? `new-${story ?? ""}`}
          conversationId={conversation?.id ?? null}
          initialMessages={(conversation?.messages ?? []).map((m) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources }))}
          prefill={prefill}
        />
      </div>
    </main>
  );
}
