import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isAllowedEmail } from "@/lib/auth";
import { allowedEmail, supabaseEnv } from "@/lib/env";

/** Supabase client for server components, actions and routes. Uses the public key and the user's session. */
export async function createServerSupabase() {
  const { url, anonKey } = supabaseEnv();
  const store = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a server component: the middleware refreshes the session instead.
        }
      },
    },
  });
}

/** The signed-in, allowed user, or a redirect to /login. */
export async function requireUser(): Promise<User> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !isAllowedEmail(data.user.email, allowedEmail())) redirect("/login");
  return data.user;
}
