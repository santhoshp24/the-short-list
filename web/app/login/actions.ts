"use server";

import { redirect } from "next/navigation";
import { isAllowedEmail } from "@/lib/auth";
import { allowedEmail } from "@/lib/env";
import { siteUrl } from "@/lib/site";
import { createServerSupabase } from "@/lib/supabase/server";

export async function sendMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().slice(0, 254);
  if (isAllowedEmail(email, allowedEmail())) {
    const supabase = await createServerSupabase();
    await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${await siteUrl()}/auth/callback` },
    });
  }
  // Same answer either way, so the page never reveals which email is allowed.
  redirect("/login?sent=1");
}
