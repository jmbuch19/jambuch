import { requireAdmin } from "@/lib/admin";
import AudioAdmin from "./audio-admin";
import { loadAudio } from "./load";

// /admin/audio: every readable chapter, whether it has audio in each voice,
// and whether that audio still matches the text and pronunciation list.
export default async function AudioPage() {
  const { db } = await requireAdmin();
  return <AudioAdmin {...await loadAudio(db)} />;
}
