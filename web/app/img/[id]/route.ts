import { type NextRequest } from "next/server";
import { isAllowedEmail } from "@/lib/auth";
import { allowedEmail } from "@/lib/env";
import { fetchImage } from "@/lib/image-proxy";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Serves the picture stored for one article, to the signed-in owner only. Nothing else can be fetched through it. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || !isAllowedEmail(auth.user.email, allowedEmail())) return new Response(null, { status: 401 });

  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const { data } = await supabase.from("articles").select("image_url").eq("id", id).maybeSingle();
  if (!data?.image_url) return new Response(null, { status: 404 });

  // Logs only the site's name and the reason, never the full link.
  const image = await fetchImage(data.image_url, fetch, (reason) => {
    let host = "unknown host";
    try {
      host = new URL(data.image_url).hostname;
    } catch {}
    console.warn(`image fetch failed: ${host} ${reason}`);
  });
  if (!image) return new Response(null, { status: 502 });
  return new Response(image.body, {
    headers: {
      "Content-Type": image.type,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
