import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { adminClient } from "@/lib/supabase-admin";
import { creditLine } from "@/lib/creators/open-parts";

export const dynamic = "force-dynamic";

// A director's creator page on vartavishva.in (owner, 4 Dec 2026): their name, a few lines, a link and the works they
// made with us. Shown only once they have a published Open project, and never if the admin has hidden it.
async function load(handle: string) {
  if (!/^[a-z0-9][a-z0-9-]{2,30}$/.test(handle)) return null;
  const db = adminClient();
  const { data: pr } = await db.from("creator_profiles").select("user_id, handle, display_name, bio, link, photo_url, hidden").eq("handle", handle).maybeSingle();
  if (!pr || pr.hidden) return null;
  const { data: works } = await db
    .from("open_project_claims")
    .select("id, parts, first_name, credit_name, published_at, open_projects(title, author, lang, youtube_url)")
    .eq("user_id", pr.user_id)
    .eq("state", "published")
    .order("published_at", { ascending: false });
  if (!works?.length) return null;
  return { pr, works: works as unknown as { id: number; parts: string[]; first_name: string; credit_name: string | null; published_at: string; open_projects: { title: string; author: string; lang: string; youtube_url: string | null } }[] };
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const d = await load((await params).handle);
  return d ? { title: `${d.pr.display_name} · Varta Vishva creator`, description: d.pr.bio?.slice(0, 160) ?? `Stories made with Varta Vishva by ${d.pr.display_name}.` } : { title: "Varta Vishva" };
}

export default async function CreatorPage({ params }: { params: Promise<{ handle: string }> }) {
  const d = await load((await params).handle);
  if (!d) notFound();
  const { pr, works } = d;
  return (
    <main style={{ minHeight: "100vh", background: "#f5f3ee", color: "#1b1f1e", fontFamily: "var(--font-body)", padding: "48px 20px 80px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", display: "flex", flexDirection: "column", gap: 28 }}>
        <a href="https://vartavishva.in/" style={{ color: "#3f4a47", textDecoration: "none", fontSize: 14, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 600 }}>
          Varta Vishva · creators
        </a>
        <section style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "center" }}>
          {pr.photo_url && <Image src={pr.photo_url} alt="" width={120} height={120} unoptimized style={{ borderRadius: "50%", objectFit: "cover", width: 120, height: 120 }} />}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: "1 1 300px" }}>
            <h1 style={{ margin: 0, fontFamily: "var(--font-heading)", fontWeight: 500, fontSize: 44 }}>{pr.display_name}</h1>
            {pr.bio && <p style={{ margin: 0, fontSize: 17, color: "#2e3735", whiteSpace: "pre-wrap" }}>{pr.bio}</p>}
            {pr.link && (
              <a href={pr.link} target="_blank" rel="noopener noreferrer nofollow" style={{ color: "#1e5c57" }}>
                {pr.link.replace(/^https:\/\//, "")} ↗
              </a>
            )}
          </div>
        </section>
        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-heading)", fontWeight: 500, fontSize: 26 }}>Made with Varta Vishva</h2>
          {works.map((w) => (
            <article key={w.id} style={{ background: "#fff", border: "1px solid #dad6cc", borderRadius: 14, padding: "16px 20px", display: "flex", flexDirection: "column", gap: 6 }}>
              <b lang={w.open_projects.lang} style={{ fontSize: 22 }}>
                {w.open_projects.title}
              </b>
              <span style={{ color: "#3f4a47" }}>
                Story: <span lang={w.open_projects.lang}>{w.open_projects.author}</span> · {creditLine(w.parts, w.credit_name || w.first_name)}
              </span>
              <span style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 15 }}>
                {w.open_projects.youtube_url && (
                  <a href={w.open_projects.youtube_url} target="_blank" rel="noopener noreferrer" style={{ color: "#1e5c57" }}>
                    Watch on YouTube ↗
                  </a>
                )}
                <a href={`https://jambuch.in/creators/projects/certificate/${w.id}`} style={{ color: "#1e5c57" }}>
                  Director’s certificate
                </a>
              </span>
            </article>
          ))}
        </section>
        <p style={{ margin: 0, color: "#3f4a47", fontSize: 14 }}>
          Want to make one too? Pick a classic story at <a href="https://jambuch.in/creators/projects">jambuch.in/creators/projects</a>: it’s free.
        </p>
      </div>
    </main>
  );
}
