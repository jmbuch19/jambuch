import type { Metadata } from "next";
import questions from "@/engine-mirror/engine/order/film-brief.json";
import LibraryHeader from "../../library/header";
import h from "../../home.module.css";
import c from "../creators.module.css";
import f from "./film.module.css";
import BriefForm from "./brief-form";

export const metadata: Metadata = {
  title: "Direct your film · Creator’s Space · jambuch.in",
  description: "Think like a director: answer the questions every film needs, from the story to the sound, and send us your film brief. We make it with you.",
};

// The Director's Brief for anyone who wants a film made (owner, 9 Dec 2026). The questions are the engine's own
// (engine/order/film-brief.json, mirrored unchanged): the same ones our studio answers before every film.
export default function DirectYourFilm() {
  return (
    <>
      <LibraryHeader cta={{ href: "/creators", label: "Creator’s Space" }} />
      <main className={c.page}>
        <section className={c.hero}>
          <p className={h.eyebrow}>Creator’s Space · the Director’s Brief</p>
          <h1 className={c.title}>Think like a director. You can make a film now.</h1>
          <p className={`gu ${c.titleGu}`} lang="gu">ડિરેક્ટરની જેમ વિચારો. હવે તમે પણ ફિલ્મ બનાવી શકો છો.</p>
          <p className={c.lede}>
            Before a single picture is painted, a director decides what the film is about, who is in it, how it looks,
            where the camera stands, how it sounds and how it ends. These are those decisions, the same ones our own
            studio makes for every film. Choose, add your own words, and send us the brief: we reply with a plan and a
            price, and make the film with you.
          </p>
          <p className={f.benchNote}>
            Options marked <span className={f.bench}>Our pick</span> are what we chose for our own first play-film, a
            Victorian family comedy. Options marked <span className={f.avoid}>Not recommended</span> say why.
          </p>
        </section>
        <BriefForm departments={questions.departments as never} owners={questions.owners} />
      </main>
    </>
  );
}
