export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Supabase environment variables are not set");
  return { url, anonKey };
}

export function allowedEmail(): string {
  return process.env.ALLOWED_EMAIL ?? "";
}
