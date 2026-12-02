import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LibraryHeader from "../../../../library/header";
import { adminClient } from "@/lib/supabase-admin";
import { mayView, viewer } from "@/lib/creators/open-rewards";
import { voiceReport, type TakeRow } from "@/lib/creators/voice-report";
import p from "../../projects.module.css";

export const metadata: Metadata = { title: "Saathi’s report on your voice · jambuch.in", robots: { index: false } };
export const dynamic = "force-dynamic";

// Saathi's report on a director's voice: for them and our admin only.
export default async function VoiceReport({ params }: { params: Promise<{ claimId: string }> }) {
  const id = Number((await params).claimId);
  const db = adminClient();
  const { data: c } = await db.from("open_project_claims").select("id, user_id, first_name, credit_name, open_projects(title, lang)").eq("id", id).maybeSingle();
  if (!c || !mayView(await viewer(), c)) notFound();
  const pj = c.open_projects as unknown as { title: string; lang: string };
  const { data: rows } = await db.from("open_project_takes").select("scene, take, status, created_at, result").eq("claim_id", id);
  const r = voiceReport((rows ?? []) as TakeRow[]);
  return (
    <>
      <LibraryHeader cta={{ href: "/creators/projects/mine", label: "My projects" }} />
      <main className={p.page} style={{ maxWidth: 760 }}>
        <section className={p.section}>
          <p className={p.eyebrow}>Saathi’s report on your voice</p>
          <h1 className={p.h1}>
            {c.credit_name || c.first_name}, reading <span lang={pj.lang}>{pj.title}</span>
          </h1>
        </section>
        <div className={p.promises} style={{ flex: "none" }}>
          <div className={p.promise}>
            <b>{r.takes}</b>takes checked
          </div>
          <div className={p.promise}>
            <b>{r.minutes} min</b>recorded
          </div>
          <div className={p.promise}>
            <b>{r.firstTimePct === null ? "–" : `${r.firstTimePct}%`}</b>scenes good first time
          </div>
        </div>
        <section className={p.panel}>
          {r.lines.map((l, i) => (
            <p key={i} style={{ margin: 0 }}>
              {l}
            </p>
          ))}
        </section>
        {r.reasons.length > 0 && (
          <section className={p.panel}>
            <b>What takes were sent back for</b>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {r.reasons.map((x) => (
                <li key={x.why}>
                  {x.why}: {x.n} time{x.n === 1 ? "" : "s"}
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className={p.muted}>Saathi measures loudness, noise, pace, the language and the words of every take. Print this page or save it as a PDF from your browser.</p>
      </main>
    </>
  );
}
