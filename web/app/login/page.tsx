import { sendMagicLink } from "./actions";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-3xl bg-surface p-8 shadow-sm ring-1 ring-line">
        <p className="font-display text-3xl font-extrabold tracking-tight">
          The Short List<span className="text-yellow">.</span>
        </p>
        {params.denied ? (
          <p className="mt-4 text-sm text-ink-2" role="alert">This site is private.</p>
        ) : params.sent ? (
          <p className="mt-4 text-sm text-ink-2" role="status">
            If that email can sign in, a link is on its way. Check your inbox.
          </p>
        ) : (
          <p className="mt-4 text-sm text-muted">Sign in with your email. We will send you a one-time link.</p>
        )}
        <form action={sendMagicLink} className="mt-6 flex flex-col gap-3">
          <label htmlFor="email" className="text-sm font-semibold">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="h-11 rounded-xl border border-line bg-ground px-3 text-base"
          />
          <button type="submit" className="h-11 rounded-xl bg-primary font-semibold text-white hover:bg-primary-2">
            Send sign-in link
          </button>
        </form>
      </div>
    </main>
  );
}
