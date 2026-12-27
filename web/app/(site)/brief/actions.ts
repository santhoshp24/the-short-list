"use server";

import { cleanFocus } from "@/lib/brief/focus";
import { saveFocus } from "@/lib/brief/store";
import { createServerSupabase, requireUser } from "@/lib/supabase/server";

export type FocusState = { focus: string; status: "idle" | "saved" | "failed" };

/** Answers in place instead of redirecting: a redirect back to this page sometimes left it on its loading screen. */
export async function updateFocus(_previous: FocusState, formData: FormData): Promise<FocusState> {
  const user = await requireUser();
  const focus = cleanFocus(formData.get("focus"));
  try {
    await saveFocus(await createServerSupabase(), user.id, focus);
    return { focus, status: "saved" };
  } catch {
    return { focus, status: "failed" };
  }
}
