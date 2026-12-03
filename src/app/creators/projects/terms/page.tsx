import type { Metadata } from "next";
import Link from "next/link";
import LibraryHeader from "../../../library/header";
import { INCOME_SHARE, OPEN_REWARDS, OPEN_RULES } from "@/config/open-projects";
import { OPEN_TERMS_VERSION } from "@/lib/creators/open-projects";
import p from "../projects.module.css";

export const metadata: Metadata = { title: "Open projects: the terms · jambuch.in" };

// The Open projects terms in plain words (owner's decisions, 2–4 Dec 2026). Every number comes from
// src/config/open-projects.ts; a change of promise raises OPEN_TERMS_VERSION.
export default function OpenTerms() {
  const S = INCOME_SHARE;
  return (
    <>
      <LibraryHeader cta={{ href: "/creators/projects", label: "Open projects" }} />
      <main className={p.page} style={{ maxWidth: 820 }}>
        <section className={p.section}>
          <p className={p.eyebrow}>Open projects · version {OPEN_TERMS_VERSION}</p>
          <h1 className={p.h1}>The terms, in plain words</h1>
          <p className={p.lead}>When you pick a project, you become its director. Here is what that means, for you and for us.</p>
        </section>

        <Block title="1. It is free">We make your project at our own cost. You pay nothing, now or later.</Block>

        <Block title="2. Your part and ours">
          You give it your voice, your telling, a translation or your direction: one or more, as you choose. We do the rest: the music, the sound, the
          pictures and the final video. Saathi guides you at every step and tells you why.
        </Block>

        <Block title="3. Your name, always">
          Your name is in the credits beside the author’s, in this video and in every later version made with your work. We never remove it.
        </Block>

        <Block title="4. What we may do with your work">
          <p style={{ margin: 0 }}>
            We publish the finished piece on our YouTube channel and our websites. Later, we or our team may make <b>new versions with your work</b>: a
            fully illustrated video, AI clips, or a film. Your credit goes with each one.
          </p>
          <p style={{ margin: "8px 0 0" }}>
            You give us this permission for always and everywhere. It isn’t exclusive: your voice and your words stay yours to use elsewhere. We ask only
            that you don’t upload our finished video to another channel as your own. Share our link, or your own copy with your family and friends.
          </p>
        </Block>

        <Block title={`5. Your share: ${S.percent}% of the YouTube income`}>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
            <li>
              <b>{S.percent}%</b> of what YouTube pays us for <b>every version that uses your work</b>, for <b>{S.years} years</b> from the day each
              version is published.
            </li>
            <li>
              Paid <b>every quarter</b>, once your share reaches <b>₹{S.minPayoutInr}</b>. A smaller amount is carried to the next quarter. Each
              quarter you get a statement: the income of each video and your share.
            </li>
            <li>
              Tax is deducted at source (TDS) as the law requires: none while our payments to you in a financial year (April–March) stay within{" "}
              <b>₹{S.tdsThresholdPerYearInr.toLocaleString("en-IN")}</b>; once they go over, <b>{S.tdsPercentWithPan}%</b> on the whole year&rsquo;s
              amount, taken from that quarter&rsquo;s payment (and the next, if needed). To pay you we need your <b>PAN</b> and a bank account in your
              name. Without a PAN the law asks for <b>{S.tdsPercentWithoutPan}%</b> of every payment. We ask for these only when there is money to pay.
            </li>
            <li>If a video earns nothing, there is nothing to share. If a video is taken down, by us or by YouTube, its share stops.</li>
          </ul>
        </Block>

        <Block title="6. We keep your work, safely">
          Your recordings and texts are kept in our private storage, so the project can be finished and later versions made. Only our team sees them.
          If you give the project back before it is made, we delete what you sent.
        </Block>

        <Block title="7. Time">
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
            <li>
              Send your first part within <b>{OPEN_RULES.startDays} days</b> of picking, or the project goes back to the board for someone else.
            </li>
            <li>
              You have up to <b>{OPEN_RULES.finishMonths} months</b> for the whole story.
            </li>
            <li>
              The story is made <b>episode by episode</b>. One episode usually takes {OPEN_RULES.sessionHours} hours. When you send one, the next opens{" "}
              {OPEN_RULES.episodeLockHours} hours later: time for Saathi to listen and our studio to make it properly.
            </li>
          </ul>
        </Block>

        <Block title="8. Your allowances">
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
            <li>{OPEN_RULES.takesPerScene} takes for each scene (we use the best).</li>
            <li>{OPEN_RULES.changeRoundsPerEpisode} round of changes for each episode, after you hear it.</li>
            <li>Up to {OPEN_RULES.repaintsPerProject} pictures repainted at your request.</li>
            <li>The pictures for the whole story are painted at the end, from the approved character paintings, so every episode looks alike.</li>
          </ul>
        </Block>

        <Block title="9. What you get when it is published">
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
            <li>Your own copy, the audio and the video, to keep and share, and {OPEN_REWARDS.clips} short clips with your name.</li>
            <li>A director’s certificate from Varta Vishva.</li>
            <li>Saathi’s report on your voice: your pace, clarity and steadiness across every take.</li>
            <li>A creator page on vartavishva.in, with your works.</li>
            <li>
              A ₹{OPEN_REWARDS.voucherInr} voucher for a story of your own in our paid studio. It comes off the advance (for a short story with no
              advance, off the final payment), only on your own login, and more than one can be used on a story. A voucher used on an advance that
              is later refunded is not given back.
            </li>
            <li>First pick of new projects, {OPEN_REWARDS.earlyAccessHours} hours before everyone else.</li>
            <li>A YouTube premiere with your name; and, if your takes are consistently good, an invitation to narrate paid productions.</li>
          </ul>
        </Block>

        <Block title="10. What we ask of you">
          You are 18 or older. The voice is your own, and an adapted telling or a translation is your own work. Nothing you add may be offensive or
          belong to someone else. You can give the project back at any time before it is made. If these terms are broken, we may end the project.
        </Block>

        <Block title="11. Your details">
          Your first name is shown on the board only if you allow it. Your email is used for this project’s messages. Your PAN and bank account are
          asked for only when there is income to pay, and are kept private.
        </Block>

        <p className={p.muted}>
          Questions? Reply to any of our emails. <Link href="/creators/projects">Back to the projects</Link>
        </p>
      </main>
    </>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={p.panel} style={{ gap: 8 }}>
      <h2 style={{ margin: 0, fontFamily: "var(--font-heading)", fontWeight: 500, fontSize: 22 }}>{title}</h2>
      <div style={{ color: "var(--ink-mid)" }}>{children}</div>
    </section>
  );
}
