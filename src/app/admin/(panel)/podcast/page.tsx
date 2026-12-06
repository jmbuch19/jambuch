import PodcastBody from "./body";
import a from "../../admin.module.css";

// The Ramayana podcast: the show's details, which chapters are episodes, and
// the feed Spotify and Apple read (docs/…-AV-Pipeline-System-Prompt.md §9.5).
export const dynamic = "force-dynamic";

export default function PodcastPage() {
  return (
    <>
      <h1 className={a.title}>Podcast</h1>
      <PodcastBody />
    </>
  );
}
