import { NextResponse, type NextRequest } from "next/server";
import { isAllowedEmail } from "@/lib/auth";
import { allowedEmail } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const supabase = await createServerSupabase();
  if (code) await supabase.auth.exchangeCodeForSession(code);
  const { data } = await supabase.auth.getUser();
  if (!data.user || !isAllowedEmail(data.user.email, allowedEmail())) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?denied=1", request.url));
  }
  return NextResponse.redirect(new URL("/", request.url));
}
