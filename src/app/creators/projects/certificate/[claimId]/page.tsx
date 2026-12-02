import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminClient } from "@/lib/supabase-admin";
import { creditLine } from "@/lib/creators/open-parts";
import PrintButton from "./print-button";

export const metadata: Metadata = { title: "Director’s certificate · Varta Vishva", robots: { index: false } };
export const dynamic = "force-dynamic";

// A director's certificate (owner, 4 Dec 2026): public once the project is published, so anyone can check the
// number. Printed or saved as a PDF from the browser (which draws Gujarati and Hindi correctly).
export default async function Certificate({ params }: { params: Promise<{ claimId: string }> }) {
  const id = Number((await params).claimId);
  const { data: c } = await adminClient()
    .from("open_project_claims")
    .select("id, first_name, credit_name, parts, published_at, state, open_projects(title, author, lang, youtube_url)")
    .eq("id", id)
    .maybeSingle();
  if (!c || c.state !== "published" || !c.published_at) notFound();
  const pj = c.open_projects as unknown as { title: string; author: string; lang: string; youtube_url: string | null };
  const name = c.credit_name || c.first_name;
  const date = new Date(c.published_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const number = `VV-OP-${new Date(c.published_at).getUTCFullYear()}-${String(c.id).padStart(4, "0")}`;
  return (
    <main style={{ minHeight: "100vh", background: "#f5f3ee", padding: "32px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <style>{`@media print { @page { size: A4 landscape; margin: 12mm } main { background: #fff !important; padding: 0 !important } .noprint { display: none !important } }`}</style>
      <article
        style={{
          width: "min(1000px, 100%)",
          aspectRatio: "1.414 / 1",
          boxSizing: "border-box",
          background: "#fffdf8",
          border: "2px solid #1e5c57",
          outline: "6px solid #e3ecea",
          outlineOffset: -14,
          borderRadius: 6,
          padding: "6% 8%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1.4em",
          textAlign: "center",
          color: "#1b1f1e",
          fontFamily: "var(--font-body)",
        }}
      >
        <span style={{ letterSpacing: "0.18em", textTransform: "uppercase", fontSize: 13, color: "#3f4a47", fontWeight: 600 }}>Varta Vishva · Studio Saathi</span>
        <h1 style={{ margin: 0, fontFamily: "var(--font-heading)", fontWeight: 500, fontSize: "clamp(28px, 4vw, 46px)" }}>Director’s certificate</h1>
        <p style={{ margin: 0, fontSize: 18, color: "#2e3735" }}>This is to certify that</p>
        <p style={{ margin: 0, fontFamily: "var(--font-heading)", fontSize: "clamp(30px, 4.6vw, 52px)", color: "#1e5c57" }}>{name}</p>
        <p style={{ margin: 0, fontSize: 18, color: "#2e3735", maxWidth: "48ch" }}>
          directed <b lang={pj.lang}>{pj.title}</b>, a story by <span lang={pj.lang}>{pj.author}</span>, published on the Varta Vishva YouTube channel on {date}.
        </p>
        <p style={{ margin: 0, fontSize: 16, color: "#3f4a47" }}>{creditLine(c.parts as string[], name)}</p>
        <div style={{ display: "flex", justifyContent: "space-between", width: "100%", marginTop: "1em", fontSize: 13, color: "#3f4a47", gap: 16, flexWrap: "wrap" }}>
          <span>Certificate {number}</span>
          <span>The Varta Vishva team · jambuch.in</span>
          <span>Check it: jambuch.in/creators/projects/certificate/{c.id}</span>
        </div>
      </article>
      <div className="noprint" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <PrintButton />
        {pj.youtube_url && (
          <a href={pj.youtube_url} target="_blank" rel="noopener noreferrer">
            Watch it on YouTube ↗
          </a>
        )}
      </div>
    </main>
  );
}
