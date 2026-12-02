import { sessionClient } from "@/lib/supabase-server";
import { isAdminEmail } from "@/lib/admin";
import { documentPdf } from "@/lib/creators/invoices";

// A GST invoice or credit note PDF: for the writer it was issued to, or the admin. /api/creators/invoice/invoice/12 or
// /api/creators/invoice/credit_note/3. Never cached by a shared cache.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = await ctx.params;
  if ((type !== "invoice" && type !== "credit_note") || !/^\d{1,12}$/.test(id)) return new Response("Not found", { status: 404 });
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return new Response("Please sign in.", { status: 401 });
  const doc = await documentPdf(type, Number(id));
  if (!doc) return new Response("Not found", { status: 404 });
  if (doc.user_id !== user.id) {
    // The admin: the same two checks as every admin page (the email and the members role).
    const { data: member } = await db.from("members").select("role").eq("user_id", user.id).maybeSingle();
    if (!isAdminEmail(user.email) || member?.role !== "admin") return new Response("Not found", { status: 404 });
  }
  return new Response(doc.bytes.slice().buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${doc.number.replace(/\//g, "-")}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
