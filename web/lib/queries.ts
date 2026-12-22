import "server-only";
import { cursorFilter, decodeCursor } from "@/lib/cursor";
import { ilikePattern } from "@/lib/search";
import { pickImageId } from "@/lib/story-image";
import type { TopicSlug } from "@/lib/topics";
import { createServerSupabase } from "@/lib/supabase/server";

export const PAGE_SIZE = 30;

type SourceRef = { name: string; paywalled: boolean } | null;

export type StoryRow = {
  id: string;
  topic: TopicSlug;
  headline: string;
  outletCount: number;
  lastUpdated: string;
  leadSource: string;
  snippet: string;
  paywalled: boolean;
  /** Article whose photo shows this story, served by /img/[id]; null when no article has one. */
  imageId: string | null;
};

export type StoryArticle = {
  id: string;
  headline: string;
  url: string;
  snippet: string;
  publishedAt: string;
  source: string;
  paywalled: boolean;
};

export type StoryWithArticles = Omit<StoryRow, "leadSource" | "snippet" | "paywalled"> & {
  firstSeen: string;
  articles: StoryArticle[];
};

type RawArticle = { id: string; headline: string; url: string; snippet: string; published_at: string; image_url: string | null; sources: SourceRef };

const STORY_COLUMNS = "id, topic, headline, outlet_count, last_updated, articles(id, snippet, published_at, image_url, sources(name, paywalled))";
/** Same columns, but only stories with an article from the filtered source — and only that source's articles embedded. */
const STORY_COLUMNS_BY_SOURCE =
  "id, topic, headline, outlet_count, last_updated, articles!inner(id, snippet, published_at, image_url, sources!inner(name, paywalled))";

/** Source name used for the Economist's feeds (all six sections share it). */
export const ECONOMIST = "The Economist";

type RawStory = {
  id: string;
  topic: string;
  headline: string;
  outlet_count: number;
  last_updated: string;
  articles: unknown;
};

function toStoryRow(s: RawStory): StoryRow {
  const articles = ((s.articles ?? []) as Omit<RawArticle, "headline" | "url">[]).sort((a, b) =>
    a.published_at.localeCompare(b.published_at),
  );
  const lead = articles[0];
  return {
    id: s.id,
    topic: s.topic as TopicSlug,
    headline: s.headline,
    outletCount: s.outlet_count,
    lastUpdated: s.last_updated,
    leadSource: lead?.sources?.name ?? "",
    snippet: lead?.snippet ?? "",
    paywalled: articles.some((a) => a.sources?.paywalled),
    imageId: pickImageId(articles),
  };
}

/** Newest stories first, optionally for one topic. `cursor` comes from encodeCursor() on the previous page's last story. */
export async function listStories(
  topic: TopicSlug | null,
  cursor?: string,
  limit: number = PAGE_SIZE,
  { source }: { source?: string } = {},
): Promise<StoryRow[]> {
  const supabase = await createServerSupabase();
  let query = supabase
    .from("stories")
    .select(source ? STORY_COLUMNS_BY_SOURCE : STORY_COLUMNS)
    .order("last_updated", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (topic) query = query.eq("topic", topic);
  if (source) query = query.eq("articles.sources.name", source);
  const after = decodeCursor(cursor);
  if (after) query = query.or(cursorFilter(after));
  const { data, error } = await query;
  if (error) throw new Error("Could not load stories");
  return ((data ?? []) as RawStory[]).map(toStoryRow);
}

/** Stories from the last `hours` hours covered by at least two outlets, most covered first. */
export async function listMostCovered(hours = 24, limit = 8, now: Date = new Date()): Promise<StoryRow[]> {
  const supabase = await createServerSupabase();
  const since = new Date(now.getTime() - hours * 3600_000).toISOString();
  const { data, error } = await supabase
    .from("stories")
    .select(STORY_COLUMNS)
    .gte("last_updated", since)
    .gte("outlet_count", 2)
    .order("outlet_count", { ascending: false })
    .order("last_updated", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load stories");
  return ((data ?? []) as RawStory[]).map(toStoryRow);
}

/** Stories whose headline contains the query, newest first. */
export async function searchStories(q: string, limit = PAGE_SIZE): Promise<StoryRow[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("stories")
    .select(STORY_COLUMNS)
    .ilike("headline", ilikePattern(q))
    .order("last_updated", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not search stories");
  return ((data ?? []) as RawStory[]).map(toStoryRow);
}

export async function getStory(id: string): Promise<StoryWithArticles | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("stories")
    .select("id, topic, headline, outlet_count, last_updated, first_seen, articles(id, headline, url, snippet, published_at, image_url, sources(name, paywalled))")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load story");
  if (!data) return null;
  const raw = (data.articles ?? []) as unknown as RawArticle[];
  const articles = raw
    .map((a) => ({
      id: a.id,
      headline: a.headline,
      url: a.url,
      snippet: a.snippet,
      publishedAt: a.published_at,
      source: a.sources?.name ?? "",
      paywalled: Boolean(a.sources?.paywalled),
    }))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return {
    id: data.id,
    topic: data.topic as TopicSlug,
    headline: data.headline,
    outletCount: data.outlet_count,
    lastUpdated: data.last_updated,
    firstSeen: data.first_seen,
    imageId: pickImageId(raw),
    articles,
  };
}
