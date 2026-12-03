import { NextResponse, type NextRequest } from "next/server";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import { deliveryLink } from "@/lib/creators/delivery";
import { deliveriesOf, keyPrefix } from "@/lib/creators/final-delivery";

export const dynamic = "force-dynamic";

// One clean file of a delivered order (brief §4 step 9, §6A rule 4, §8): only the writer who owns it, only after the
// final payment, only after the deletion box is ticked, only a finished file. Every download is logged (no refund
// after it), then the browser goes to a 15-minute link.
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const key = req.nextUrl.searchParams.get("key") ?? "";
  const back = new URL("/creators/start", req.url);
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  if (!user) return NextResponse.redirect(back);
  const db = adminClient();
  const { data: r } = await db.from("creator_requests").select("id, user_id, state, deliveries, downloaded_at").eq("id", id).maybeSingle();
  if (!r || r.user_id !== user.id || r.state !== "delivered") return NextResponse.redirect(back);
  const file = deliveriesOf(r).find((d) => d.stage === "final" && d.key === key && key.startsWith(keyPrefix(id, "final")));
  if (!file) return NextResponse.redirect(back);
  const { count } = await db.from("creator_consents").select("id", { count: "exact", head: true }).eq("request_id", id).eq("kind", "deletion_ack");
  if (!count) return NextResponse.redirect(back);
  let url: string;
  try {
    url = await deliveryLink(id, key, file.kind);
  } catch (e) {
    console.error("creators: download refused", id, key, e instanceof Error ? e.message : e);
    return NextResponse.redirect(back);
  }
  const now = new Date().toISOString();
  await db.from("creator_downloads").insert({
    request_id: id,
    user_id: user.id,
    file_key: key,
    ip: (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null,
    user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300) || null,
  });
  if (!r.downloaded_at) await db.from("creator_requests").update({ downloaded_at: now }).eq("id", id).is("downloaded_at", null);
  return NextResponse.redirect(url);
}
