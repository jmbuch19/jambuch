import type { Metadata } from "next";
import Link from "next/link";
import { WORK_SLUG, loadShow } from "@/lib/podcast";
import { adminClient } from "@/lib/supabase-admin";
import { youtubeId } from "@/lib/youtube";
import { storedPricingSettings } from "@/lib/creators/flow";
import { launchOn } from "@/lib/creators/pricing";
import LibraryHeader from "../library/header";
import YouTubePlayer from "../youtube-player";
import h from "../home.module.css";
import c from "./creators.module.css";

export const metadata: Metadata = {
  title: "Creator's Space · Your story, heard and seen · jambuch.in",
  description:
    "A paid studio service: writers turn their stories into narrated audio stories or illustrated videos, in Gujarati, Hindi or English. Start with a short sample.",
};

// Refresh the links (Spotify, YouTube, example video) from Supabase every few minutes.
export const revalidate = 300;

// Creator's Space, first step (21 Nov 2026): what we make, examples, how it works, and a
// way into the question flow. A paid service, kept apart from the free Courtyard. The team voice
// throughout: "we / our / us", never a person's name (owner's decision, 26 Nov 2026).
// The configurator, quotes and payments come later (docs/CREATORS_SPACE_BRIEF.md).
export default async function CreatorsPage() {
  const db = adminClient();
  const [show, text, pricing, openProjects] = await Promise.all([
    loadShow(db).catch(() => null),
    db.from("site_text").select("key, en").like("key", "creators.%").then((r) => Object.fromEntries((r.data ?? []).map((x) => [x.key, x.en ?? ""]))),
    storedPricingSettings().catch(() => null),
    // Open projects on the board (0 until the table exists and one is listed).
    db.from("open_projects").select("id", { count: "exact", head: true }).eq("status", "listed").then((r) => r.count ?? 0, () => 0),
  ]);
  // The launch terms, from the same setting as the price (owner, 1 Dec 2026); off by itself after the date.
  const launch = pricing && launchOn(pricing) ? pricing.launch : null;
  const launchUntil = launch
    ? new Date(`${launch.until}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
    : "";
  // An example video can be set in admin (site_text "creators.example_video": a YouTube link).
  const video = youtubeId(text["creators.example_video"] ?? null);

  return (
    <>
      <LibraryHeader cta={{ href: "/creators/start", label: "Start your story" }} />
      <main className={c.page}>
        <section className={c.hero}>
          <p className={h.eyebrow}>Creator’s Space · a paid studio service</p>
          <h1 className={c.title}>Your story, heard and seen.</h1>
          <p className={`gu ${c.titleGu}`} lang="gu">
            તમારી વાર્તા — સંભળાય અને દેખાય.
          </p>
          <p className={c.lede}>
            Send us your story in Gujarati, Hindi or English. We turn it into a narrated audio story or an illustrated
            video, with character voices, music, sound and pauses, made with the same care as the Ramayana audio plays and
            videos on this site.
          </p>
          <div className={h.buttons}>
            <Link href="/creators/start" className={h.btnAccent}>
              Start your story
            </Link>
            <a href="#examples" className={h.btnOutline}>
              Hear and see our work
            </a>
            <Link href="/creators/film" className={h.btnOutline}>
              Direct your film
            </Link>
          </div>
          {launch && (
            <p className={c.small}>
              <b>Launch price until {launchUntil}:</b> our cost only, nothing for our team’s time; from ₹
              {launch.minimum_inr.toLocaleString("en-IN")}. For stories up to about {launch.max_minutes} minutes, one story at a
              time, while this month’s launch places last.
            </p>
          )}
        </section>

        {/* The Director's Brief (owner, 9 Dec 2026): anyone can direct a film here first. */}
        <section className={c.block} aria-labelledby="direct">
          <p className={h.eyebrow}>The Director’s Brief</p>
          <h2 id="direct" className={c.h2}>Think like a director. You can make a film now.</h2>
          <p lang="gu" className={`gu ${c.text}`}>ડિરેક્ટરની જેમ વિચારો. હવે તમે પણ ફિલ્મ બનાવી શકો છો.</p>
          <p className={c.text}>
            The story, the cast, the look, the camera, the sound, the ending: answer the questions a director answers
            before a film is made, the same ones our studio uses for its own films, and send us your brief. We reply with a
            plan and a price.
          </p>
          <div className={h.buttons}>
            <Link href="/creators/film" className={h.btnAccent}>
              Direct your film
            </Link>
          </div>
        </section>

        {/* StudioSaathi intro (draft, 30 Nov 2026, branch only until the owner approves the copy).
            Names and lines: docs/CREATORS_SPACE_BRIEF.md §0A; drafts and Hindi: docs/STUDIOSAATHI_COPY.md.
            A text wordmark only: no logo until one is approved. */}
        <section className={`${c.block} ${c.saathi}`} aria-labelledby="saathi">
          <p className={h.eyebrow}>Varta Vishva · Creator’s Space</p>
          <h2 id="saathi" className={c.wordmark}>
            StudioSaathi
            <span lang="gu" className={`gu ${c.wordmarkGu}`}>
              સ્ટુડિયોસાથી
            </span>
          </h2>
          <p className={c.mainLine}>Your story. Our company.</p>
          <p lang="gu" className={`gu ${c.mainLineGu}`}>
            તમારી વાર્તા, અમારો સાથ.
          </p>
          <p className={c.lede}>
            StudioSaathi is your production companion in Varta Vishva’s Creator’s Space. It turns your story into an
            audio play or an illustrated video, from start to finish, guiding you at each step and asking for your OK at
            each one.
          </p>
          <p lang="gu" className={`gu ${c.text}`}>
            સ્ટુડિયોસાથી એટલે વાર્તા વિશ્વના ક્રિએટર્સ સ્પેસમાં આપનો પ્રોડક્શન-સાથી: આપની વાર્તાને ઓડિયો નાટક કે
            ઇલસ્ટ્રેટેડ વિડિયો સુધી પહોંચાડે, દરેક સ્ટેપ પર ગાઈડ કરે અને આપની મંજૂરી લે.
          </p>
          <div className={c.lockups}>
            <p className={c.lockup}>
              You pen the page, Saathi sets the stage.
              <span className={c.whisper}>From word to screen, together</span>
            </p>
            <p lang="gu" className={`gu ${c.lockup}`}>
              લખો તમે, જીવંત કરે સાથી.
              <span className={c.whisperGu}>શબ્દથી સ્ક્રીન સુધી, સાથે</span>
            </p>
          </div>
        </section>

        <section className={c.block} aria-labelledby="make">
          <h2 id="make" className={c.h2}>
            What we make
          </h2>
          <div className={c.cards}>
            <article className={c.card}>
              <h3>Audio story</h3>
              <p>
                Your story read aloud like a radio play: a narrator, a separate voice for each character, background music,
                sound effects and pauses where the story needs them. Delivered as an MP3.
              </p>
            </article>
            <article className={c.card}>
              <h3>Illustrated video</h3>
              <p>
                The audio story with paintings made for each moment, in a style you choose, with slow camera movement and
                captions. Ready for YouTube.
              </p>
            </article>
            <article className={c.card}>
              <h3>Shorts</h3>
              <p>A few 45–60 second vertical clips from your video, each with a hook, for Shorts, Reels and WhatsApp.</p>
            </article>
          </div>
          <p className={c.small}>
            Any of these can also be made in a second language. Long stories become a series of episodes.
          </p>
          <p className={c.small}>
            <b>Where you may use it:</b> online and offline publishing: YouTube, Spotify, websites, social media and
            personal use. Not for film, TV broadcast, cinema or games: for those, a music replacement add-on is needed
            before release.
          </p>
        </section>

        <section className={c.block} aria-labelledby="ways">
          <h2 id="ways" className={c.h2}>
            Two ways to make it
          </h2>
          <div className={c.cards}>
            <article className={c.card}>
              <h3>Studio-made</h3>
              <p>
                Our automatic studio makes your story from your plan, and our team checks it. The fastest way, and the
                sample is ₹499, or half the price if that is less.
              </p>
            </article>
            <article className={c.card}>
              <h3>Varta Vishva Directors</h3>
              <p lang="gu" className="gu">
                વાર્તા વિશ્વ દિગ્દર્શકો દ્વારા
              </p>
              <p>
                One of our directors calls you within 2 days, then directs your story scene by scene: every voice, sound,
                pause and picture. The sample is ₹999. Our directors take a few new stories each week; Premium is always
                made this way.
              </p>
            </article>
          </div>
          {/* Open projects (owner, 2 Dec 2026): shown once at least one is on the board. */}
          {openProjects > 0 && (
            <p className={c.text}>
              <b>No story of your own yet?</b> Pick one of our <Link href="/creators/projects">open projects</Link>: a classic story, free to make with
              your voice, your telling or your language, published on our YouTube channel with your name in the credits.
            </p>
          )}
        </section>

        <section id="examples" className={c.block} aria-labelledby="work">
          <h2 id="work" className={c.h2}>
            Hear and see our work
          </h2>
          <p className={c.text}>
            The Ramayana in Gujarati, made here chapter by chapter: dramatised audio plays and illustrated videos.
          </p>
          {video && (
            <div className={c.video}>
              <YouTubePlayer id={video} title="An example video" />
            </div>
          )}
          <div className={c.links}>
            <Link href={`/library/${WORK_SLUG}`} className={h.btnOutline}>
              Listen in the reader 🎧
            </Link>
            {show?.spotifyUrl && (
              <a href={show.spotifyUrl} target="_blank" rel="noopener noreferrer" className={h.btnOutline}>
                Listen on Spotify
              </a>
            )}
            {show?.youtubeUrl && (
              <a href={show.youtubeUrl} target="_blank" rel="noopener noreferrer" className={h.btnOutline}>
                Watch on YouTube
              </a>
            )}
          </div>
        </section>

        <section className={c.block} aria-labelledby="how">
          <h2 id="how" className={c.h2}>
            How it works
          </h2>
          <ol className={c.steps}>
            <li>
              <b>Sign in with your email and send your story.</b> It is checked against our content guidelines, then you answer a few questions about it. Nothing is paid yet.
            </li>
            <li>
              <b>You get a one-page plan and a fixed price</b>: voices, music, pictures, length. Change it until it is right.
            </li>
            <li>
              <b>A 30–60 second sample (₹499; ₹999 with Varta Vishva Directors)</b> of your own story, so you can hear
              and see the style before you order the full piece. If you go ahead, the sample fee is taken off the full
              price.
            </li>
            <li>
              <b>The full piece:</b> you listen or watch, and flag anything to correct. Our mistakes are always fixed free.
            </li>
            <li>
              <b>You download your files</b> and share them wherever you like.
            </li>
          </ol>
          <p className={c.small}>
            Prices and terms are confirmed in your quote before you pay anything. More in our{" "}
            <Link href="/creators/faq">questions and answers</Link>.
          </p>
        </section>

        <section id="guidelines" className={c.block} aria-labelledby="dont">
          <h2 id="dont" className={c.h2}>
            What we don’t make
          </h2>
          <ul className={`${c.text} ${c.guidelines}`}>
            <li>Song lyrics or long passages from someone else’s published work, without written permission.</li>
            <li>Hate or contempt against any religion, caste, community or group, or mockery of anyone’s faith.</li>
            <li>Real people shown in a harmful way: defamed, mocked, or saying what they never said.</li>
            <li>Sexual content, anything that harms children, or violence beyond what the story needs.</li>
            <li>Political propaganda, or medical, legal or money claims presented as fact.</li>
          </ul>
          <p className={c.small}>
            Every story is checked against this list when it is sent, before anything is paid. If something needs to
            change, we suggest how.
          </p>
        </section>

        <section id="request" className={`${c.block} ${c.requestBlock}`} aria-labelledby="ask">
          <h2 id="ask" className={c.h2}>
            Start your story
          </h2>
          <p className={c.text}>
            Sign in with your email (we send a short code, no password), paste your story, and answer a few questions
            about it. You see your plan and fixed price before paying anything; the sample comes next.
          </p>
          <div className={h.buttons}>
            <Link href="/creators/start" className={h.btnAccent}>
              Start your story
            </Link>
          </div>
        </section>

        <p className={c.apart}>
          Creator’s Space is a paid service. It is separate from the <Link href="/courtyard">Courtyard</Link>, where sharing
          is free and no money is made from your work. · <Link href="/creators/faq">Questions and answers</Link> ·{" "}
          <Link href="/creators/terms">Terms</Link> · <Link href="/creators/privacy">Privacy</Link>
        </p>
      </main>
    </>
  );
}
