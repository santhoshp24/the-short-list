"use server";

import { redirect } from "next/navigation";
import { deleteConversation } from "@/lib/check/store";
import { createServerSupabase, requireUser } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function deleteCheck(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (UUID.test(id)) await deleteConversation(await createServerSupabase(), id);
  redirect("/check");
}
