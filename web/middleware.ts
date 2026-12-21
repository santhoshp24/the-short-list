import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth";
import { buildCsp } from "@/lib/csp";
import { allowedEmail, supabaseEnv } from "@/lib/env";

export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const { url, anonKey } = supabaseEnv();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const access = decideAccess(request.nextUrl.pathname, data.user?.email, allowedEmail());
  if (access !== "allow" && request.nextUrl.pathname.startsWith("/api/")) {
    response = NextResponse.json({ error: "Sign in required" }, { status: 401 });
  } else if (access !== "allow") {
    const target = new URL("/login", request.url);
    if (access === "deny") target.searchParams.set("denied", "1");
    response = NextResponse.redirect(target);
  }
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
