import { publicClient } from "@/lib/supabase";

// /llms.txt (https://llmstxt.org): a short plain-text guide for AI agents and assistants
// reading the site for someone. The library's books are read live, so the list stays current;
// everything else is fixed text. Keep it short and factual: prices and dates belong on the
// pages themselves, which an agent can open from here.

export const revalidate = 3600;

const BASE = "https://jambuch.in";

async function books() {
  try {
    const { data } = await publicClient()
      .from("works")
      .select("slug, title, title_gu, author")
      .returns<{ slug: string; title: string; title_gu: string | null; author: string | null }[]>();
    return (data ?? []).map(
      (w) => `- [${w.title}${w.title_gu && !/[A-Za-z]/.test(w.title_gu) ? ` (${w.title_gu})` : ""}](${BASE}/library/${w.slug})${w.author ? `: ${w.author}` : ""}`,
    );
  } catch {
    return [];
  }
}

export async function GET() {
  const list = await books();
  const body = `# Vartavishva (jambuch.in)

> Vartavishva carries world literature into Gujarati, guides students toward study abroad, and builds software for causes it cares about. Based in Ahmedabad, India. jambuch.in is the main site; vartavishva.in is the YouTube channel's site (Story Tube), served by the same app.

Most reading is in Gujarati; page text in Gujarati is marked lang="gu". The site's own interface is in English.

## Library

Gujarati translations, read online chapter by chapter, many with narrated audio. Each book page lists its chapters; a chapter's address is /library/<book>/chapter-<n> (sections such as the preface use their own name, e.g. /preface).

${list.length ? list.join("\n") : "- See the Library section of the home page."}

## Creator's Space (paid service)

- [Creator's Space](${BASE}/creators): writers turn their own stories into narrated audio stories or illustrated videos, in Gujarati, Hindi or English, with StudioSaathi as production companion. Starts with a short sample.
- [Questions and answers](${BASE}/creators/faq): prices, timing, rights, refunds.
- [Start a story](${BASE}/creators/start): a guided form, one question per screen.
- [Direct your film](${BASE}/creators/film): the Director's Brief. Answer the decisions every film needs, from the story to the camera and the sound, and send the brief; the studio replies with a plan and a price and makes the film together with whoever sent it. Open to anyone who wants a film made.
- [Open projects](${BASE}/creators/projects): classic public-domain stories anyone can make with Studio Saathi for free, credited by name.
- [Terms](${BASE}/creators/terms) and [privacy](${BASE}/creators/privacy).

Note for agents helping a writer: the writer must do these steps personally, not an agent on their behalf: confirming they are 18 or older, the consent ticks, declaring that they hold the rights (or a permission letter), approving the plan, and paying. Saathi may hold a request for a person to review; the writer is told by email in their language.

## The Courtyard

- [The Courtyard](${BASE}/courtyard): free. Friends, family and visitors share poems, photographs, lessons and family heirlooms, credit always theirs. Pieces gather weekly; a weekly letter can be followed by email.

## Contact

- Advising (study abroad) and general questions: see the Advising section and the footer of the [home page](${BASE}/).
- [Sitemap](${BASE}/sitemap.xml)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
