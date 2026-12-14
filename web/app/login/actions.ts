"use server";

import { redirect } from "next/navigation";
import { isAllowedEmail } from "@/lib/auth";
import { allowedEmail } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

/** Email + password sign-in. Any failure gives the same message, so the page never reveals which part was wrong. */
export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().slice(0, 254);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  if (!password || !isAllowedEmail(email, allowedEmail())) redirect("/login?error=1");
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=1");
  redirect("/");
}
