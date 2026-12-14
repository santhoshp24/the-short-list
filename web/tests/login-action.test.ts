import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: vi.fn(async () => ({ auth: { signInWithPassword } })),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

function form(email: string, password: string) {
  const f = new FormData();
  f.set("email", email);
  f.set("password", password);
  return f;
}

beforeEach(() => {
  process.env.ALLOWED_EMAIL = "santosh@example.com";
  signInWithPassword.mockReset();
});

describe("signIn", () => {
  it("signs the owner in and goes home", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    const { signIn } = await import("@/app/login/actions");
    await expect(signIn(form(" Santosh@Example.com ", "correct-horse"))).rejects.toThrow("REDIRECT:/");
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "Santosh@Example.com", password: "correct-horse" });
  });

  it("shows the same error for a wrong password", async () => {
    signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const { signIn } = await import("@/app/login/actions");
    await expect(signIn(form("santosh@example.com", "wrong"))).rejects.toThrow("REDIRECT:/login?error=1");
  });

  it("never asks Supabase about an email that is not allowed", async () => {
    const { signIn } = await import("@/app/login/actions");
    await expect(signIn(form("stranger@example.com", "x"))).rejects.toThrow("REDIRECT:/login?error=1");
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("rejects an empty password without calling Supabase", async () => {
    const { signIn } = await import("@/app/login/actions");
    await expect(signIn(form("santosh@example.com", ""))).rejects.toThrow("REDIRECT:/login?error=1");
    expect(signInWithPassword).not.toHaveBeenCalled();
  });
});
