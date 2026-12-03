import type { Metadata } from "next";
import Link from "next/link";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import LibraryHeader from "../../../library/header";
import SignInForm from "../../start/sign-in-form";
import { INCOME_SHARE, OPEN_REWARDS } from "@/config/open-projects";
import { creditLine } from "@/lib/creators/open-parts";
import { indiaDate, type Deliverable } from "@/lib/creators/open-projects";
import ProfileForm from "./profile-form";
import PayeeForm from "./payee-form";
import { quarterName } from "@/lib/creators/income-share";

const rs = (n: number | string) => `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
import p from "../projects.module.css";

export const metadata: Metadata = { title: "My projects · Open projects · jambuch.in", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATE: Record<string, string> = { active: "In progress", making: "In our studio", published: "Published", released: "Given back", expired: "Lapsed" };
const KIND: Record<string, string> = { video: "The video", audio: "The audio", clip: "A clip" };

type Row = {
  id: number;
  state: string;
  parts: string[];
  first_name: string;
  credit_name: string | null;
  claimed_at: string;
  published_at: string | null;
  deliverables: Deliverable[];
  open_projects: { slug: string; title: string; lang: string; youtube_url: string | null };
};

// The director's own page: every project they picked, and what each one earned them (owner, 4 Dec 2026).
export default async function MyProjects() {
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  if (!user) {
    return (
      <>
        <LibraryHeader cta={{ href: "/creators/projects", label: "Open projects" }} />
        <main className={p.page} style={{ maxWidth: 560 }}>
          <h1 className={p.h2}>My projects</h1>
          <p className={p.muted}>Sign in with the email you picked your project with.</p>
          <SignInForm />
        </main>
      </>
    );
  }
  const db = adminClient();
  const [{ data: claims }, { data: vouchers }, { data: profile }, { data: payouts }, { data: payee }] = await Promise.all([
    db
      .from("open_project_claims")
      .select("id, state, parts, first_name, credit_name, claimed_at, published_at, deliverables, open_projects(slug, title, lang, youtube_url)")
      .eq("user_id", user.id)
      .order("claimed_at", { ascending: false }),
    db.from("creator_vouchers").select("code, amount_inr, reason, used_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    db.from("creator_profiles").select("handle, display_name, bio, link, photo_url").eq("user_id", user.id).maybeSingle(),
    db.from("open_payouts").select("quarter, earned_inr, carried_in, gross_inr, tds_percent, tds_inr, net_inr, status, held_why, paid_at, reference").eq("user_id", user.id).order("quarter", { ascending: false }),
    db.from("creator_payees").select("legal_name, pan_last4, bank_last4, ifsc").eq("user_id", user.id).maybeSingle(),
  ]);
  const list = (claims ?? []) as unknown as Row[];
  const published = list.filter((c) => c.state === "published");
  const first = list[0];
  const base = (first?.first_name ?? "creator")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const suggested = { handle: (base.length >= 3 ? base : `${base}-creator`).slice(0, 30), name: first?.credit_name || first?.first_name || "" };

  return (
    <>
      <LibraryHeader cta={{ href: "/creators/projects", label: "Open projects" }} />
      <main className={p.page} style={{ maxWidth: 900 }}>
        <section className={p.section}>
          <p className={p.eyebrow}>Open projects</p>
          <h1 className={p.h1}>My projects</h1>
        </section>

        {!list.length && (
          <p className={p.empty}>
            You haven’t picked a project yet. <Link href="/creators/projects">See the open projects</Link>
          </p>
        )}

        {list.map((c) => {
          const pj = c.open_projects;
          return (
            <section key={c.id} className={p.panel}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "baseline", justifyContent: "space-between" }}>
                <h2 className={`${p.title} ${p[`script_${pj.lang}`]}`} lang={pj.lang} style={{ fontSize: 24 }}>
                  {pj.title}
                </h2>
                <span className={p.muted}>
                  {STATE[c.state] ?? c.state} · picked {indiaDate(c.claimed_at)}
                  {c.published_at ? ` · published ${indiaDate(c.published_at)}` : ""}
                </span>
              </div>
              <span className={p.muted}>Your credit: “{creditLine(c.parts, c.credit_name || c.first_name)}”</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {(c.state === "active" || c.state === "making") && (
                  <Link className={p.button} href={`/creators/projects/${pj.slug}`}>
                    Open your project
                  </Link>
                )}
                {c.state === "published" && pj.youtube_url && (
                  <a className={p.button} href={pj.youtube_url} target="_blank" rel="noopener noreferrer">
                    Watch on YouTube ↗
                  </a>
                )}
                {c.state === "published" && (
                  <Link className={p.ghost} href={`/creators/projects/certificate/${c.id}`}>
                    Your certificate
                  </Link>
                )}
                {["active", "making", "published"].includes(c.state) && (
                  <Link className={p.ghost} href={`/creators/projects/report/${c.id}`}>
                    Saathi’s report on your voice
                  </Link>
                )}
              </div>
              {(c.deliverables ?? []).length > 0 && (
                <div>
                  <b>Your own copy</b>
                  <ul className={p.sentList}>
                    {c.deliverables.map((d) => (
                      <li key={d.key}>
                        <a href={`/api/creators/projects/file/${c.id}?key=${encodeURIComponent(d.key)}`}>
                          {KIND[d.kind] ?? d.kind}: {d.name}
                        </a>{" "}
                        · {(d.bytes / 1e6).toFixed(1)} MB
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {c.state === "published" && !(c.deliverables ?? []).length && (
                <span className={p.muted}>Your own copy (the audio, the video and {OPEN_REWARDS.clips} clips) is on its way.</span>
              )}
            </section>
          );
        })}

        {(vouchers ?? []).length > 0 && (
          <section className={p.panel}>
            <b>Your vouchers</b>
            {(vouchers ?? []).map((v) => (
              <span key={v.code}>
                <b style={{ fontFamily: "monospace", fontSize: 17 }}>{v.code}</b>: ₹{v.amount_inr} off a story of your own in our studio
                {v.used_at ? " (used)" : ". It comes off the advance automatically when you order a story of your own, on the same login (for a short story with no advance, off the final payment)."}
              </span>
            ))}
          </section>
        )}

        {published.length > 0 && (
          <>
            <section className={p.panel}>
              <b>Your share of the YouTube income</b>
              <span className={p.muted}>
                {INCOME_SHARE.percent}% of what YouTube pays us for each version that uses your work, for {INCOME_SHARE.years} years, paid each quarter once
                it reaches ₹{INCOME_SHARE.minPayoutInr}. We’ll ask for your PAN and bank account when there is something to pay.{" "}
                <Link href="/creators/projects/terms">The terms</Link>
              </span>
              {(payouts ?? []).length > 0 && (
                <ul className={p.sentList}>
                  {(payouts ?? []).map((x) => (
                    <li key={x.quarter}>
                      <b>{quarterName(x.quarter)}</b>: {rs(x.gross_inr)}
                      {Number(x.carried_in) ? ` (with ${rs(x.carried_in)} carried in)` : ""} ·{" "}
                      {x.status === "paid"
                        ? `paid ${rs(x.net_inr)}${Number(x.tds_inr) ? ` after TDS of ${rs(x.tds_inr)}` : " (no TDS)"} on ${String(x.paid_at).slice(0, 10)}`
                        : x.status === "due"
                          ? `${rs(x.net_inr)} to be paid${Number(x.tds_inr) ? ` after TDS of ${rs(x.tds_inr)}` : " (no TDS)"}`
                          : x.status === "held"
                            ? `waiting: ${x.held_why}`
                            : `carried to next quarter (under ₹${INCOME_SHARE.minPayoutInr})`}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <PayeeForm saved={payee ? { legal_name: payee.legal_name, pan_last4: payee.pan_last4, bank_last4: payee.bank_last4, ifsc: payee.ifsc } : null} />
            <ProfileForm
              profile={profile ? { handle: profile.handle, display_name: profile.display_name, bio: profile.bio ?? "", link: profile.link ?? "", photo_url: profile.photo_url } : null}
              suggested={suggested}
            />
            {profile && (
              <p className={p.muted} style={{ margin: 0 }}>
                Your page: <a href={`https://vartavishva.in/creators/${profile.handle}`}>vartavishva.in/creators/{profile.handle}</a>
              </p>
            )}
          </>
        )}
      </main>
    </>
  );
}
