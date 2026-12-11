import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminClient } from "@/lib/supabase-admin";
import { FORM_ROUNDS, KINDS, nextRound } from "@/engine-mirror/engine/corrections.mjs";
import LibraryHeader from "../../library/header";
import h from "../../home.module.css";
import c from "../../creators/creators.module.css";
import FixForm from "./fix-form";

export const metadata: Metadata = { title: "Corrections · jambuch.in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// The corrections form for one delivered piece (Jaydeep, 11 Dec 2026). The link is private (made in the admin,
// sent to the author); the page is never indexed. Two rounds here; the third by email with attachments.
export default async function Fix({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{24}$/.test(token)) notFound();
  const db = adminClient();
  const { data: link } = await db.from("correction_links").select("id, title, watch_url, length_s, closed").eq("token", token).is("deleted_at", null).maybeSingle();
  if (!link) notFound();
  const { data: lists } = await db.from("correction_lists").select("round, list").eq("link_id", link.id).is("deleted_at", null).order("round");
  const next = nextRound(lists?.length ?? 0);
  const earlier = (lists?.[0]?.list as { items?: { n: number; at?: string; want: string }[] } | undefined)?.items ?? [];
  const kinds = Object.entries(KINDS).map(([id, l]) => ({ id, en: l.en, gu: l.gu }));
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

  return (
    <>
      <LibraryHeader cta={{ href: "/", label: "jambuch.in" }} />
      <main className={c.page}>
        <section className={c.hero}>
          <p className={h.eyebrow}>Corrections · સુધારા</p>
          <h1 className={c.title}>{link.title}</h1>
          <p className={c.lede}>
            Thank you for watching. Tell us what to correct: for each place, the time, what is there now and what it should be.
            Write in Gujarati, Hindi or English.
          </p>
          <p className={`gu ${c.titleGu}`} lang="gu">દરેક સુધારા માટે સમય, હાલ શું છે અને શું હોવું જોઈએ તે લખો. ગુજરાતી, હિન્દી કે અંગ્રેજીમાં લખી શકો છો.</p>
          {link.watch_url && <p><a href={link.watch_url} target="_blank" rel="noopener noreferrer">Watch the version to correct{link.length_s ? ` (${mmss(link.length_s)})` : ""}</a></p>}
        </section>
        {link.closed ? (
          <p className={c.lede}>This piece is closed for corrections. Please reply to our email if anything is still wrong.</p>
        ) : next.by === "email" ? (
          <p className={c.lede}>
            We have both your lists ({FORM_ROUNDS} rounds). If something is still not right, please reply to our email and attach
            your notes, pictures or documents. / બંને યાદીઓ મળી ગઈ છે. હજી કંઈ બાકી હોય તો અમારા ઇમેઇલનો જવાબ આપો અને ફાઇલો જોડો.
          </p>
        ) : (
          <FixForm token={token} round={next.round} kinds={kinds} earlier={earlier} lengthS={link.length_s ?? 0} />
        )}
      </main>
    </>
  );
}
