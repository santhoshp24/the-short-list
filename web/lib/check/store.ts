import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CheckSource } from "@/lib/check/sources";
import { VERDICTS, type Verdict } from "@/lib/check/verdict";

export type ConversationSummary = { id: string; title: string; updatedAt: string };
export type StoredMessage = { id: string; role: "user" | "assistant"; content: string; verdicts: Verdict[]; sources: CheckSource[]; createdAt: string };
export type Conversation = { id: string; title: string; messages: StoredMessage[] };

// All reads and writes go through the signed-in user's client, so row-level security keeps them to that user.
const saveFailed = () => new Error("Could not save check");
const loadFailed = () => new Error("Could not load checks");

export async function listConversations(sb: SupabaseClient, limit = 50): Promise<ConversationSummary[]> {
  const { data, error } = await sb.from("check_conversations").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(limit);
  if (error) throw loadFailed();
  return (data ?? []).map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at }));
}

export async function getConversation(sb: SupabaseClient, id: string): Promise<Conversation | null> {
  const { data, error } = await sb
    .from("check_conversations")
    .select("id, title, check_messages(id, role, content, verdicts, sources, created_at)")
    .eq("id", id)
    .order("created_at", { referencedTable: "check_messages", ascending: true })
    .maybeSingle();
  if (error) throw loadFailed();
  if (!data) return null;
  const rows = (data.check_messages ?? []) as Record<string, unknown>[];
  return {
    id: data.id,
    title: data.title,
    messages: rows.map((m) => ({
      id: m.id as string,
      role: m.role as "user" | "assistant",
      content: m.content as string,
      verdicts: ((m.verdicts as string[]) ?? []).filter((v): v is Verdict => (VERDICTS as readonly string[]).includes(v)),
      sources: Array.isArray(m.sources) ? (m.sources as CheckSource[]) : [],
      createdAt: m.created_at as string,
    })),
  };
}

export async function createConversation(sb: SupabaseClient, userId: string, title: string): Promise<string> {
  const { data, error } = await sb.from("check_conversations").insert({ user_id: userId, title }).select("id").single();
  if (error || !data) throw saveFailed();
  return data.id;
}

export async function addMessage(
  sb: SupabaseClient,
  m: { conversationId: string; userId: string; role: "user" | "assistant"; content: string; verdicts?: Verdict[]; sources?: CheckSource[] },
): Promise<string> {
  const { data, error } = await sb
    .from("check_messages")
    .insert({ conversation_id: m.conversationId, user_id: m.userId, role: m.role, content: m.content, verdicts: m.verdicts ?? [], sources: m.sources ?? [] })
    .select("id")
    .single();
  if (error || !data) throw saveFailed();
  await sb.from("check_conversations").update({ updated_at: new Date().toISOString() }).eq("id", m.conversationId);
  return data.id;
}

export async function deleteConversation(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb.from("check_conversations").delete().eq("id", id);
  if (error) throw saveFailed();
}
