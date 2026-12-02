import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminClient } from "@/lib/supabase-admin";
import { episodeDefs, makePlan } from "@/lib/creators/open-plan";
import { indiaMonth, monthName } from "@/lib/creators/open-pool";
import { sessionClient } from "@/lib/supabase-server";
import LibraryHeader from "../../../library/header";
import SignInForm from "../../start/sign-in-form";
import { CLAIM_DAYS, claimOn, daysLeft, rightsOf, indiaDate, lapsesAt, myClaim, projectBySlug, shownName, type Claim, type Project } from "@/lib/creators/open-projects";
import { LANG_NAME, cardStyle, genreOf } from "../genre";
import PickArea from "./pick-area";
import Tracker from "./tracker";
import p from "../projects.module.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const pj = await projectBySlug((await params).slug);
  return pj ? { title: `${pj.title} · Open projects · jambuch.in`, description: pj.pitch } : { title: "Open projects · jambuch.in" };
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const pj = await projectBySlug((await params).slug);
  if (!pj || pj.status === "retired") notFound();
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  const [live, mine] = await Promise.all([claimOn(pj.id), user ? myClaim(user.id) : null]);
  const isMine = !!mine && mine.project_id === pj.id;
  // The writer's takes and Saathi's verdict on each (scenes are the home PC's mood-map segments).
  const { data: takeRows } = isMine
    ? await adminClient().from("open_project_takes").select("id, scene, take, status, result, name").eq("claim_id", mine!.id).order("scene").order("take")
    : { data: [] };
  const takes = (takeRows ?? []).map((t) => {
    const r = (t.result ?? {}) as { problems?: string[]; notes?: string[]; seconds?: number };
    return { id: t.id as number, scene: t.scene as number, take: t.take as number, status: t.status as string, name: t.name as string, seconds: r.seconds ?? null, problems: r.problems ?? [], notes: r.notes ?? [] };
  });
  const scenes = (pj.presets?.segments ?? []).map((s) => s.title);
  // Saathi's plan: episode by episode, the 24-hour lock, the 3 months.
  const plan = isMine ? makePlan(episodeDefs(pj.presets, pj.minutes), mine!.claimed_at, mine!.episodes_sent ?? {}) : null;
  const g = genreOf(pj.genre);

  const head = (
    <section className={p.section}>
      <div className={p.chips}>
        <span className={p.genre}>{g.title.en}</span>
        <span className={p.lang}>{LANG_NAME[pj.lang]}</span>
        {pj.minutes && (
          <span className={p.muted}>
            ≈ {pj.minutes} min{pj.chars ? ` · about ${pj.chars.toLocaleString("en-IN")} characters` : ""}
          </span>
        )}
      </div>
      <h1 className={`${p.bigTitle} ${p[`script_${pj.lang}`]}`} lang={pj.lang}>
        {pj.title}
      </h1>
      <p className={p.author} style={{ fontSize: 20 }} lang={pj.lang}>
        {pj.author}{" "}
        <span className={p.muted}>
          {pj.author_years ? `(${pj.author_years}) · ` : ""}first published {pj.first_published}
        </span>
      </p>
      <p className={p.lead}>{pj.about || pj.pitch}</p>
    </section>
  );

  return (
    <>
      <LibraryHeader cta={{ href: "/creators/projects", label: "All open projects" }} />
      <div className={p.band} style={cardStyle(pj.genre)} />
      <main className={p.page} style={cardStyle(pj.genre)}>
        {isMine ? (
          <Tracker
            project={{ slug: pj.slug, title: pj.title, lang: pj.lang }}
            claim={{
              parts: mine!.parts,
              state: mine!.state,
              started: !!mine!.started_at,
              daysLeft: daysLeft(mine!),
              until: indiaDate(lapsesAt(mine!)),
              firstName: mine!.first_name,
              showName: mine!.show_name,
              creditName: mine!.credit_name ?? "",
              directionNotes: mine!.direction_notes ?? "",
              studioMonth: mine!.pool_month && mine!.pool_month > indiaMonth() ? monthName(mine!.pool_month) : null,
              sent: (mine!.sent ?? []).map((s) => ({ name: s.name, part: s.part, at: indiaDate(s.at), chars: s.chars ?? null })),
            }}
            takes={takes}
            scenes={scenes}
            plan={plan!}
            welcomed={!!mine!.welcomed_at}
            head={head}
            prepared={<Prepared pj={pj} />}
          />
        ) : (
          <PickArea
            slug={pj.slug}
            title={pj.title}
            author={pj.author}
            translator={rightsOf(pj).translator}
            lang={pj.lang}
            status={sideStatus(pj, live, !!user, mine)}
            pickedBy={live ? shownName(live) : null}
            pickedUntil={live && live.state === "active" && !live.started_at ? indiaDate(lapsesAt(live)) : null}
            claimDays={CLAIM_DAYS}
            rights={rightsLine(pj)}
            head={head}
            prepared={<Prepared pj={pj} />}
            signIn={<SignInForm />}
          />
        )}
      </main>
    </>
  );
}

// What the side box shows to this visitor.
function sideStatus(pj: Project, live: Claim | null, signedIn: boolean, mine: Claim | null) {
  if (pj.status === "published") return "published" as const;
  if (pj.status === "making" || live?.state === "making") return "making" as const;
  if (live) return "picked" as const;
  if (pj.status !== "listed") return "closed" as const;
  if (!signedIn) return "signin" as const;
  if (mine) return "has_other" as const;
  return "open" as const;
}

function rightsLine(pj: Project) {
  const r = rightsOf(pj);
  if (!r.died || !r.year) return "Public domain in India and worldwide (checked by our studio before listing).";
  // A named translator died before 1966; an unnamed one ("translated by various writers") counts 60 years from
  // publication (home PC, 2 Dec 2026).
  const translator = r.translator ? (/various|unnamed/i.test(r.translator) ? `, its translation (${r.translator}) is over 60 years old,` : `, the translator ${r.translator} before 1966,`) : "";
  return `Public domain: the author died in ${r.died}${translator} and this text was first published in ${r.year}, so it is free to use in India and worldwide.`;
}

// The studio's groundwork, from the home PC's presets; what hasn't arrived yet says so.
function Prepared({ pj }: { pj: Project }) {
  const s = pj.presets ?? {};
  const rights = rightsOf(pj);
  const pending = <span className={p.muted}>Being prepared by our studio</span>;
  return (
    <section className={p.section} aria-labelledby="ready">
      <div>
        <h2 id="ready" className={p.h2}>
          Already prepared by our studio
        </h2>
        <p className={p.muted} style={{ margin: "4px 0 0" }}>
          The same groundwork as every chapter we make. Change anything you like.
        </p>
      </div>
      <dl className={p.prep}>
        <div>
          <dt>The text</dt>
          <dd>
            {s.source ||
              (rights.url ? (
                <>
                  From <a href={rights.url} target="_blank" rel="noopener noreferrer">Wikisource</a>
                  {rights.edition ? `, a transcription of the ${rights.edition}` : ""}, checked line by line against the scan. Nothing a later reprint
                  added, and no modern notes.
                </>
              ) : (
                "Wikisource, checked line by line against the old printed scan. No modern notes."
              ))}
          </dd>
        </div>
        <div>
          <dt>The mood map</dt>
          <dd>
            {s.segments?.length ? (
              <span className={p.segments}>
                {s.segments.map((x, i) => (
                  <span key={i} className={p.segment} lang={pj.lang}>
                    {i + 1} · {x.title}
                  </span>
                ))}
              </span>
            ) : (
              pending
            )}
          </dd>
        </div>
        <div>
          <dt>Characters and voices</dt>
          <dd lang={pj.lang}>
            {s.characters?.length
              ? s.characters.map((c, i) => (
                  <span key={i}>
                    {i > 0 && " · "}
                    {c.name}
                    {c.manner && <span className={p.muted}> ({c.manner})</span>}
                  </span>
                ))
              : pending}
          </dd>
        </div>
        <div>
          <dt>How words are said</dt>
          <dd>{s.pronunciation ? "A pronunciation list for the names and old words, the same one our voices use." : pending}</dd>
        </div>
        <div>
          <dt>The pictures</dt>
          <dd>{s.pictures || pending}</dd>
        </div>
      </dl>
    </section>
  );
}

