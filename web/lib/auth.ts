/** Who may use the site. The database enforces the same rule with row-level security. */
export const PUBLIC_PATHS = ["/login", "/auth/callback"];

export function isAllowedEmail(email: string | undefined | null, allowed: string): boolean {
  const want = allowed.trim().toLowerCase();
  return Boolean(email && want && email.trim().toLowerCase() === want);
}

export type Access = "allow" | "login" | "deny";

export function decideAccess(pathname: string, email: string | undefined | null, allowed: string): Access {
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) return "allow";
  if (!email) return "login";
  return isAllowedEmail(email, allowed) ? "allow" : "deny";
}
