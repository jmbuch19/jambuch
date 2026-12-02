import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { listPrivate, signedPrivateUrl } from "@/lib/r2";
import { storyTextKey } from "@/lib/creators/take-job";
import { claimFields, creditLine, daysLeft, groundworkApproved, indiaDate, projectFields, rightsOf, type Claim, type Project } from "@/lib/creators/open-projects";
import { deliverableRemove, inviteToNarrate, releaseClaim, saveProject, toggleProfile } from "./actions";
import DeliverablesUpload from "./deliverables";

const SHOWN = ["active", "making", "published"];
import a from "../../../admin.module.css";

// Open projects (owner, 2 Dec 2026): every project with its status, the home PC's presets, and the writer's claim
// with what they sent. A project is on the board only when it is "listed" (after the groundwork is done).
export const dynamic = "force-dynamic";

const STATUS_HELP: Record<string, string> = {
  prep: "being prepared (not on the board)",
  listed: "on the board, open to pick",
  making: "in the studio",
  published: "on YouTube",
  retired: "taken off",
};

export default async function OpenProjectsAdmin({ searchParams }: { searchParams: Promise<{ not_ready?: string }> }) {
  await requireAdmin();
  const notReady = (await searchParams).not_ready ?? "";
  const db = adminClient();
  const [{ data: projects }, { data: claims }] = await Promise.all([
    db.from("open_projects").select(projectFields).order("sort"),
    db.from("open_project_claims").select(claimFields).order("claimed_at", { ascending: false }).limit(200),
  ]);
  const all = (projects ?? []) as Project[];
  const cl = (claims ?? []) as Claim[];
  const links = new Map<string, string>();
  for (const c of cl.filter((x) => SHOWN.includes(x.state))) {
    for (const s of [...(c.sent ?? []), ...(c.deliverables ?? [])]) {
      const url = await signedPrivateUrl({ bucket: "private", key: s.key, url: "" }, 3600).catch(() => null);
      if (url) links.set(s.key, url);
    }
  }
  // Saathi's verdict on each take, by file.
  const liveIds = cl.filter((x) => SHOWN.includes(x.state)).map((x) => x.id);
  const { data: takeRows } = liveIds.length ? await db.from("open_project_takes").select("key, status, result, kept_note").in("claim_id", liveIds) : { data: [] };
  const verdicts = new Map((takeRows ?? []).map((t) => [t.key as string, { status: t.status as string, problems: [...(((t.result ?? {}) as { problems?: string[] }).problems ?? []), ...(t.kept_note ? [`Kept by the director: “${t.kept_note}”`] : t.status === "kept" ? ["Kept by the director."] : [])] }]));
  // Which projects have their story text (for the words check).
  const { data: profiles } = await db.from("creator_profiles").select("user_id, handle, display_name, hidden").order("updated_at", { ascending: false }).limit(100);
  const hasText = new Set<string>();
  for (const pj of all) if ((await listPrivate(storyTextKey(pj.id)).catch(() => [])).length) hasText.add(pj.id);

  return (
    <>
      <p className={a.crumb}>
        <Link href="/admin/creators">← Creator’s Space</Link>
      </p>
      <h1 className={a.title}>Open projects</h1>
      <p className={a.intro}>
        Free public-domain stories a writer picks and makes with us. Put a project on the board (“listed”) only when the home PC’s groundwork is
        in: the text, the approved mood map, characters, pronunciation and picture style. <Link href="/creators/projects">See the board →</Link> · <Link href="/admin/creators/income">Credits and income →</Link>
      </p>

      {all.map((pj) => {
        const live = cl.find((c) => c.project_id === pj.id && SHOWN.includes(c.state));
        const past = cl.filter((c) => c.project_id === pj.id && !SHOWN.includes(c.state));
        return (
          <section key={pj.id} id={`p-${pj.id}`} className={a.gapTop} style={{ borderTop: "1px solid #ddd", paddingTop: 16 }}>
            <h2 style={{ margin: 0 }}>
              <span lang={pj.lang}>{pj.title}</span> <span className={a.mutedSmall}>· {pj.author} · {pj.first_published} · {pj.lang} · {pj.genre}</span>
            </h2>
            <p className={a.mutedSmall} style={{ margin: "4px 0 0" }}>
              Home PC groundwork: <b>{pj.presets?.status ?? "not sent yet"}</b>
              {groundworkApproved(pj) ? " · ready to list" : " · can be listed once the home PC marks it approved"}
              {rightsOf(pj).url && (
                <>
                  {" "}
                  · <a href={rightsOf(pj).url!}>Wikisource</a>
                </>
              )}
              {rightsOf(pj).translator ? ` · translator ${rightsOf(pj).translator}` : ""}
            </p>
            {notReady === pj.id && (
              <p role="alert" style={{ margin: "6px 0 0", padding: "6px 10px", background: "#fbf3dc", border: "1px solid #c98a2b", borderRadius: 6 }}>
                Not listed: the home PC hasn’t approved this project’s groundwork yet (its presets need <code>&quot;status&quot;: &quot;approved&quot;</code>).
              </p>
            )}
            <form action={saveProject} style={{ display: "grid", gap: 8, marginTop: 8, maxWidth: 820 }}>
              <input type="hidden" name="id" value={pj.id} />
              <label>
                Status{" "}
                <select name="status" defaultValue={pj.status}>
                  {Object.keys(STATUS_HELP).map((s) => (
                    <option key={s} value={s}>
                      {s}: {STATUS_HELP[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Minutes <input name="minutes" type="number" min={1} max={120} defaultValue={pj.minutes ?? ""} style={{ width: 80 }} /> · characters{" "}
                <input name="chars" type="number" min={1} defaultValue={pj.chars ?? ""} style={{ width: 110 }} />
              </label>
              <label>
                YouTube link (when published) <input name="youtube_url" defaultValue={pj.youtube_url ?? ""} style={{ width: 420 }} placeholder="https://www.youtube.com/watch?v=…" />
              </label>
              <label>
                YouTube premiere (India time; the director is emailed when it is set){" "}
                <input
                  name="premiere_at"
                  type="datetime-local"
                  defaultValue={pj.premiere_at ? new Date(Date.parse(pj.premiere_at) + 330 * 60_000).toISOString().slice(0, 16) : ""}
                />
              </label>
              <label>
                Longer description (English, optional)
                <textarea name="about" rows={2} defaultValue={pj.about ?? ""} style={{ width: "100%" }} />
              </label>
              <details>
                <summary>Presets from the home PC (JSON: segments, characters, pronunciation, pictures, source)</summary>
                <textarea name="presets" rows={8} defaultValue={JSON.stringify(pj.presets ?? {}, null, 2)} style={{ width: "100%", fontFamily: "monospace" }} />
              </details>
              <details>
                <summary>
                  The story’s text, from the home PC’s text.txt{" "}
                  <span className={a.mutedSmall}>({hasText.has(pj.id) ? "given: Saathi checks recordings against it" : "not given yet: the words check is skipped"}; paste to replace)</span>
                </summary>
                <textarea name="story_text" rows={6} lang={pj.lang} style={{ width: "100%" }} placeholder="Paste the whole text here" />
              </details>
              <div>
                <button type="submit">Save</button>
              </div>
            </form>

            {live ? (
              <div style={{ marginTop: 10, padding: "10px 12px", background: "#f3f1ea", borderRadius: 6 }}>
                <b>
                  {live.state === "published" ? "Published with" : live.state === "making" ? "In the studio with" : "Picked by"} {live.first_name}
                </b>{" "}
                ({live.email}) · {live.parts.join(", ")} · picked {indiaDate(live.claimed_at)} ·{" "}
                {live.started_at ? `started ${indiaDate(live.started_at)}` : `${daysLeft(live)} days left to start`} · name on board: {live.show_name ? "yes" : "no"}
                <div className={a.mutedSmall}>Credit: “{creditLine(live.parts, live.credit_name || live.first_name)}”</div>
                {(live.sent ?? []).length > 0 && (
                  <ul>
                    {live.sent.map((s) => (
                      <li key={s.key}>
                        {links.get(s.key) ? <a href={links.get(s.key)}>{s.name}</a> : s.name} · {s.part} · {indiaDate(s.at)}
                        {s.bytes ? ` · ${(s.bytes / 1e6).toFixed(1)} MB` : ""}
                        {s.chars ? ` · ${s.chars.toLocaleString("en-IN")} characters` : ""}
                        {verdicts.get(s.key) && (
                          <>
                            {" "}
                            · Saathi: <b>{verdicts.get(s.key)!.status}</b>
                            {verdicts.get(s.key)!.problems.length ? ` (${verdicts.get(s.key)!.problems.join(" ")})` : ""}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {live.direction_notes && (
                  <p style={{ whiteSpace: "pre-wrap" }}>
                    <b>Direction:</b> {live.direction_notes}
                  </p>
                )}
                <div style={{ marginTop: 8 }}>
                  <b>The director’s own copy</b> <span className={a.mutedSmall}>(the video, the audio and 3 clips; they download it from their page)</span>
                  {(live.deliverables ?? []).length > 0 && (
                    <ul>
                      {live.deliverables.map((d) => (
                        <li key={d.key}>
                          {links.get(d.key) ? <a href={links.get(d.key)}>{d.name}</a> : d.name} · {d.kind} · {(d.bytes / 1e6).toFixed(1)} MB{" "}
                          <form action={deliverableRemove} style={{ display: "inline" }}>
                            <input type="hidden" name="claim_id" value={live.id} />
                            <input type="hidden" name="key" value={d.key} />
                            <button type="submit">remove</button>
                          </form>
                        </li>
                      ))}
                    </ul>
                  )}
                  <DeliverablesUpload claimId={live.id} />
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                  <a href={`/creators/projects/report/${live.id}`}>Saathi’s voice report →</a>
                  {live.state === "published" && <a href={`/creators/projects/certificate/${live.id}`}>Certificate →</a>}
                  {live.invited_at ? (
                    <span className={a.mutedSmall}>Invited to narrate paid work {indiaDate(live.invited_at)}</span>
                  ) : (
                    <form action={inviteToNarrate}>
                      <input type="hidden" name="claim_id" value={live.id} />
                      <button type="submit">Invite to narrate paid productions</button>
                    </form>
                  )}
                  {live.state !== "published" && (
                    <form action={releaseClaim}>
                      <input type="hidden" name="claim_id" value={live.id} />
                      <button type="submit">Release this claim (back to the board)</button>
                    </form>
                  )}
                </div>
              </div>
            ) : (
              <p className={a.mutedSmall}>No one has it now.</p>
            )}
            {past.length > 0 && (
              <p className={a.mutedSmall}>
                Earlier: {past.map((c) => `${c.first_name} (${c.state}, ${indiaDate(c.claimed_at)})`).join(" · ")}
              </p>
            )}
          </section>
        );
      })}
      <section className={a.gapTop} style={{ borderTop: "2px solid #ddd", paddingTop: 16 }}>
        <h2 style={{ margin: 0 }}>Creator pages on vartavishva.in</h2>
        {(profiles ?? []).length === 0 ? (
          <p className={a.mutedSmall}>None yet: a director can make one once their first project is published.</p>
        ) : (
          <ul>
            {(profiles ?? []).map((pr) => (
              <li key={pr.user_id}>
                <a href={`https://vartavishva.in/creators/${pr.handle}`}>{pr.display_name}</a> · /creators/{pr.handle} {pr.hidden ? "· hidden" : ""}{" "}
                <form action={toggleProfile} style={{ display: "inline" }}>
                  <input type="hidden" name="user_id" value={pr.user_id} />
                  <input type="hidden" name="hidden" value={pr.hidden ? "0" : "1"} />
                  <button type="submit">{pr.hidden ? "Show it again" : "Hide this page"}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
