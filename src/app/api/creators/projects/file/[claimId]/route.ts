import { adminClient } from "@/lib/supabase-admin";
import { signedPrivateUrl } from "@/lib/r2";
import { mayView, viewer } from "@/lib/creators/open-rewards";

// The director's own copy (their finished audio, video and clips): a short-lived download link, for them or our admin.
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ claimId: string }> }) {
  const id = Number((await params).claimId);
  const key = new URL(request.url).searchParams.get("key") ?? "";
  const { data: c } = await adminClient().from("open_project_claims").select("user_id, deliverables").eq("id", id).maybeSingle();
  if (!c || !mayView(await viewer(), c)) return new Response("Not found", { status: 404 });
  if (!((c.deliverables ?? []) as { key: string }[]).some((d) => d.key === key)) return new Response("Not found", { status: 404 });
  const url = await signedPrivateUrl({ bucket: "private", key, url: "" }, 900);
  return url ? Response.redirect(url, 302) : new Response("Not available", { status: 503 });
}
