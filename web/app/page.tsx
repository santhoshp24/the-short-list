import { requireUser } from "@/lib/supabase/server";

export default async function Home() {
  await requireUser();
  return <main className="p-8 font-display text-3xl font-extrabold">The Short List</main>;
}
