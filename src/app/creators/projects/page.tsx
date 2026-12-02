import type { Metadata } from "next";
import Link from "next/link";
import { sessionClient } from "@/lib/supabase-server";
import LibraryHeader from "../../library/header";
import { boardProjects, myClaim, daysLeft, type BoardItem } from "@/lib/creators/open-projects";
import { adminClient } from "@/lib/supabase-admin";
import { LANG_NAME as LANG, cardStyle, genreOf } from "./genre";
import { earlyUntil } from "@/lib/creators/open-rewards";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
import p from "./projects.module.css";

export const metadata: Metadata = {
  title: "Open projects · Creator's Space · jambuch.in",
  description: "Classic public-domain stories, free to make with Studio Saathi: your voice, your telling or your language, published with your name in the credits.",
};
export const dynamic = "force-dynamic";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "gu", label: LANG.gu },
  { id: "hi", label: LANG.hi },
  { id: "en", label: LANG.en },
];

export default async function ProjectsBoard({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const sp = await searchParams;
  const lang = ["gu", "hi", "en"].includes(sp.lang ?? "") ? sp.lang! : "all";
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  const [all, mine] = await Promise.all([boardProjects(), user ? myClaim(user.id) : null]);
  const shown = all.filter((x) => lang === "all" || x.lang === lang);
  const open = all.filter((x) => x.board === "open").length;
  const minePj = mine ? ((await adminClient().from("open_projects").select("slug, title").eq("id", mine.project_id).maybeSingle()).data ?? null) : null;

  return (
    <>
      <LibraryHeader cta={{ href: "/creators", label: "Creator’s Space" }} />
      <main className={p.page}>
        <section className={p.hero}>
          <div className={p.heroText}>
            <p className={p.eyebrow}>Creator’s Space · Open projects · Free</p>
            <h1 className={p.h1}>
              Classic stories,
              <br />
              waiting for your voice.
            </h1>
            <p className={p.lead}>
              Pick one. Give it your voice, your telling or your language. Saathi and our studio do the rest, free. It is published on our
              YouTube channel, with your name in the credits beside the author’s.
            </p>
          </div>
          <div className={p.promises}>
            <div className={p.promise}>
              <b>Free</b>We make it at our cost.
            </div>
            <div className={p.promise}>
              <b>Your credit</b>Named in the video, for good.
            </div>
            <div className={p.promise}>
              <b>On our channel</b>Share the link anywhere.
            </div>
          </div>
        </section>

        <ol className={p.rules} aria-label="How it works">
          <li>
            <span className={p.num}>1</span>
            <span>
              <b>One project at a time.</b> First come, first served.
            </span>
          </li>
          <li>
            <span className={p.num}>2</span>
            <span>
              <b>14 days to make a start.</b> Otherwise it goes back to the board.
            </span>
          </li>
          <li>
            <span className={p.num}>3</span>
            <span>
              <b>Others see your first name</b> on the project, if you allow it.
            </span>
          </li>
        </ol>

        {user && !mine && (
          <p className={p.muted} style={{ margin: 0 }}>
            <Link href="/creators/projects/mine">My projects</Link>: what you have made with us, your certificate and your copy.
          </p>
        )}
        {mine && minePj && (
          <div className={p.mine}>
            <span>
              Your project: <b>{minePj.title}</b>
              {mine.state === "active" && !mine.started_at && <> · {daysLeft(mine)} days to make a start</>}
            </span>
            <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link className={p.ghost} href={`/creators/projects/${minePj.slug}`}>
                Open your project
              </Link>
              <Link className={p.ghost} href="/creators/projects/mine">
                My projects
              </Link>
            </span>
          </div>
        )}

        <section aria-labelledby="list" className={p.section}>
          <div className={p.listHead}>
            <h2 id="list" className={p.h2}>
              The projects{" "}
              <span className={p.muted}>
                · {open} open of {all.length}
              </span>
            </h2>
            <nav className={p.pills} aria-label="Language">
              {FILTERS.map((f) => (
                <Link
                  key={f.id}
                  href={f.id === "all" ? "/creators/projects" : `/creators/projects?lang=${f.id}`}
                  className={`${p.pill} ${lang === f.id ? p.pillOn : ""}`}
                  aria-current={lang === f.id ? "page" : undefined}
                >
                  {f.label}
                </Link>
              ))}
            </nav>
          </div>
          {shown.length ? (
            <div className={p.grid}>
              {shown.map((x) => (
                <Card key={x.id} x={x} />
              ))}
            </div>
          ) : (
            <p className={p.empty}>The first projects are being prepared by our studio. Please look in again soon.</p>
          )}
        </section>

        <section className={p.muted} style={{ display: "flex", flexWrap: "wrap", gap: "16px 40px", borderTop: "1px solid var(--border)", paddingTop: 24 }}>
          <p style={{ margin: 0, flex: "1 1 420px" }}>
            Every story here is free to use in India and on YouTube worldwide: its author died before 1966, and it was first published before
            1931. We use the original text, never a modern edition’s notes.
          </p>
          <p style={{ margin: 0, flex: "1 1 320px" }}>
            Have a story of your own? <Link href="/creators/start">Start your story</Link>: that is our paid studio service.
          </p>
        </section>
      </main>
    </>
  );
}

function Card({ x }: { x: BoardItem }) {
  const g = genreOf(x.genre);
  return (
    <article className={p.card} style={cardStyle(x.genre)}>
      <div className={p.chips}>
        <span className={p.genre}>{g.title.en}</span>
        <span className={p.lang}>{LANG[x.lang]}</span>
        {x.minutes && <span className={p.muted}>≈ {x.minutes} min</span>}
      </div>
      <h3 className={`${p.title} ${p[`script_${x.lang}`]}`} lang={x.lang}>
        <Link href={`/creators/projects/${x.slug}`}>{x.title}</Link>
      </h3>
      <p className={p.author} lang={x.lang}>
        {x.author} <span className={p.muted}>· {x.first_published}</span>
      </p>
      <p className={p.pitch}>{x.pitch}</p>
      {x.premiere_at && Date.parse(x.premiere_at) > Date.now() && <span className={p.inStudio}>Premiere on YouTube: {when(x.premiere_at)}</span>}
      <div className={p.foot}>
        {x.board === "open" && (
          <>
            <span className={p.open}>{earlyUntil(x.listed_at) ? `Early pick for our directors until ${when(earlyUntil(x.listed_at)!)}` : "Open"}</span>
            <Link className={p.button} href={`/creators/projects/${x.slug}`}>
              Pick this project
            </Link>
          </>
        )}
        {x.board === "picked" && (
          <>
            <span>
              Picked by <b>{x.by}</b> · {x.since}
            </span>
            {x.until && <span className={p.muted}>back on the board if not started by {x.until}</span>}
          </>
        )}
        {x.board === "making" && (
          <>
            <span>{x.by ? <>Being made with <b>{x.by}</b></> : "Being made"}</span>
            <span className={p.inStudio}>In the studio</span>
          </>
        )}
        {x.board === "published" && (
          <>
            <span>{x.by ? <>Presented by <b>{x.by}</b></> : "Published"}</span>
            {x.youtube_url && (
              <a href={x.youtube_url} target="_blank" rel="noopener noreferrer">
                Watch on YouTube ↗
              </a>
            )}
          </>
        )}
      </div>
    </article>
  );
}
