import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { voiceSettings, PREVIEW_TEXT } from "@/lib/creators/voices";
import { DEFAULT_MODEL, SAMPLE_LANGS, listVoices, sampleSettings, type SampleLang } from "@/lib/creators/sample";
import { offerAction, previewAction, removeVoice, saveVoice } from "./actions";
import a from "../../../admin.module.css";

// Voices writers can choose for their narrator (owner, 3 Dec 2026): add a cleared voice, make a preview per language,
// listen, then offer it. Writers hear the offered previews before paying for their sample.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LANGS: SampleLang[] = ["gu", "hi", "en"];

export default async function VoicesPage() {
  await requireAdmin();
  const [{ voices }, account, sample] = await Promise.all([voiceSettings(), listVoices().catch(() => []), sampleSettings()]);
  const nameOf = (id: string) => account.find((v) => v.voice_id === id)?.name;
  return (
    <>
      <p className={a.crumb}>
        <Link href="/admin/creators">← Creator’s Space</Link>
      </p>
      <h1 className={a.title}>Voices writers can choose</h1>
      <p className={a.mutedSmall}>
        Before paying for their sample, a writer hears the preview of every voice offered in their story’s language and picks their narrator; the sample
        is then made in it. Only add voices whose engine card says <b>client_use: yes</b> — never the Ramayana cast or narrator. A language reaches
        writers only when you switch on “offer” after listening. With nothing offered, the language’s default narrator in the sample settings is used
        {LANGS.map((l) => ` · ${SAMPLE_LANGS[l]}: ${nameOf(sample.voices?.[l]?.voice_id ?? "") ?? sample.voices?.[l]?.voice_id ?? "none"}`).join("")}.
      </p>

      {voices.map((v) => (
        <section key={v.voice_id} className={a.gapTop}>
          <h2>
            {v.name} <span className={a.mutedSmall}>({v.engine_id ?? "no engine id"} · {nameOf(v.voice_id) ?? v.voice_id})</span>
          </h2>
          <p className={a.mutedSmall}>{v.about}</p>
          <ul>
            {LANGS.map((l) => {
              const L = v.langs[l];
              return (
                <li key={l} style={{ marginBottom: 8 }}>
                  <b>{SAMPLE_LANGS[l]}</b>
                  {L?.preview ? (
                    <>
                      {" "}
                      <audio controls preload="none" src={L.preview} style={{ verticalAlign: "middle", height: 32 }} />{" "}
                      <form action={offerAction} style={{ display: "inline" }}>
                        <input type="hidden" name="voice_id" value={v.voice_id} />
                        <input type="hidden" name="lang" value={l} />
                        <input type="hidden" name="offered" value={L.offered ? "" : "on"} />
                        <button type="submit">{L.offered ? "✓ Offered to writers: stop offering" : "Offer to writers"}</button>
                      </form>
                    </>
                  ) : (
                    <span className={a.mutedSmall}> no preview yet</span>
                  )}{" "}
                  <form action={previewAction} style={{ display: "inline" }}>
                    <input type="hidden" name="voice_id" value={v.voice_id} />
                    <input type="hidden" name="lang" value={l} />
                    <input name="model_id" defaultValue={L?.model_id ?? DEFAULT_MODEL[l]} size={10} aria-label="Model" />{" "}
                    <button type="submit">{L?.preview ? "Make the preview again" : "Make a preview"}</button>
                  </form>
                </li>
              );
            })}
          </ul>
          <form action={removeVoice}>
            <input type="hidden" name="voice_id" value={v.voice_id} />
            <button type="submit">Remove this voice</button>
          </form>
        </section>
      ))}

      <h2 className={a.gapTop}>Add or edit a voice</h2>
      <form action={saveVoice} className={a.form}>
        <label>
          Voice (from your ElevenLabs account)
          <select name="voice_id" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {account.map((v) => (
              <option key={v.voice_id} value={v.voice_id}>
                {v.name} · {v.category ?? ""} · {v.voice_id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Engine card id (e.g. creator-n3)
          <input name="engine_id" maxLength={60} />
        </label>
        <label>
          Name writers see (plain, no person’s name: e.g. “Warm older woman”)
          <input name="name" maxLength={60} required />
        </label>
        <label>
          A line about it, for writers
          <input name="about" maxLength={300} />
        </label>
        <label>
          Gender
          <select name="gender" defaultValue="other">
            <option value="male">male</option>
            <option value="female">female</option>
            <option value="other">other</option>
          </select>
        </label>
        <label>
          <input type="checkbox" name="cleared" required /> Its engine card says client_use: yes (not a Ramayana cast or narrator voice)
        </label>
        <button type="submit" className={a.primary}>
          Save the voice
        </button>
      </form>
      <p className={a.mutedSmall}>Previews read: “{PREVIEW_TEXT.en}” (and the same in Gujarati and Hindi).</p>
    </>
  );
}
