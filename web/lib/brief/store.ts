import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type Edition, editionDay, isNewOnHome, parseEdition } from "@/lib/brief/edition";

export const MAX_ATTEMPTS = 3;
export type WeekStatus = "ready" | "waiting" | "failed" | "not-set-up";
export type BriefPage = { edition: Edition | null; days: string[]; week: WeekStatus };

const loadFailed = () => new Error("Could not load the AI Brief");

/** The asked-for edition (or the newest), the days of every edition, and how this week's is doing. Null if `day` has none. */
export async function getBriefPage(sb: SupabaseClient, day: string | null, now: Date): Promise<BriefPage | null> {
  const due = editionDay(now);
  const [ready, thisWeek] = await Promise.all([
    sb.from("ai_briefs").select("edition_day").eq("status", "ready").order("edition_day", { ascending: false }).limit(200),
    sb.from("ai_briefs").select("status, attempts").eq("edition_day", due).maybeSingle(),
  ]);
  if ([ready.error?.code, thisWeek.error?.code].some((c) => c === "PGRST205" || c === "42P01")) {
    return { edition: null, days: [], week: "not-set-up" }; // the database script hasn't been run yet
  }
  if (ready.error || thisWeek.error) throw loadFailed();
  const days = (ready.data ?? []).map((r) => r.edition_day as string);
  const w = thisWeek.data;
  const week: WeekStatus = w?.status === "ready" ? "ready" : (w?.attempts ?? 0) >= MAX_ATTEMPTS ? "failed" : "waiting";
  if (day && !days.includes(day)) return null;
  const shown = day ?? days[0];
  if (!shown) return { edition: null, days, week };
  const { data, error } = await sb.from("ai_briefs").select("edition").eq("edition_day", shown).maybeSingle();
  if (error) throw loadFailed();
  return { edition: parseEdition(shown, data?.edition), days, week };
}

/** This week's edition for the home page, Friday to Sunday. The home page must open whatever happens here, so a failure is null. */
export async function getHomeBrief(sb: SupabaseClient, now: Date): Promise<Edition | null> {
  const day = editionDay(now);
  if (!isNewOnHome(day, now)) return null;
  const { data, error } = await sb.from("ai_briefs").select("edition").eq("edition_day", day).eq("status", "ready").maybeSingle();
  if (error || !data) return null;
  const edition = parseEdition(day, data.edition);
  return edition.findings.length ? edition : null;
}

export async function getFocus(sb: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await sb.from("profiles").select("interest_profile").eq("user_id", userId).maybeSingle();
  if (error) throw loadFailed();
  return data?.interest_profile ?? "";
}

export async function saveFocus(sb: SupabaseClient, userId: string, focus: string): Promise<void> {
  const row = { user_id: userId, interest_profile: focus, updated_at: new Date().toISOString() };
  const { error } = await sb.from("profiles").upsert(row, { onConflict: "user_id" });
  if (error) throw new Error("Could not save the focus");
}
