"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveProfile } from "../actions";
import p from "../projects.module.css";

type Profile = { handle: string; display_name: string; bio: string; link: string; photo_url: string | null };

// The director's creator page on vartavishva.in: a name, a few lines, a link and a photo.
export default function ProfileForm({ profile, suggested }: { profile: Profile | null; suggested: { handle: string; name: string } }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className={p.panel}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        start(async () => {
          const r = await saveProfile(form);
          setMsg(r.ok ? { ok: true, text: "Saved. Your page is live." } : { ok: false, text: r.error ?? "" });
          if (r.ok) router.refresh();
        });
      }}
    >
      <b>Your creator page</b>
      <label className={p.field}>
        Page address: vartavishva.in/creators/…
        <input name="handle" defaultValue={profile?.handle ?? suggested.handle} required pattern="[a-z0-9][a-z0-9-]{2,30}" />
      </label>
      <label className={p.field}>
        Name to show
        <input name="display_name" defaultValue={profile?.display_name ?? suggested.name} required maxLength={60} />
      </label>
      <label className={p.field}>
        A few lines about you (up to 600 characters)
        <textarea name="bio" rows={4} maxLength={600} defaultValue={profile?.bio ?? ""} />
      </label>
      <label className={p.field}>
        A link (your channel or page; optional)
        <input name="link" type="url" defaultValue={profile?.link ?? ""} placeholder="https://" />
      </label>
      <label className={p.field}>
        Photo (JPG, PNG or WebP, under 2 MB){profile?.photo_url ? ": you have one; choose another to replace it" : ""}
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      <div>
        <button type="submit" className={p.button} disabled={pending}>
          {pending ? "Saving…" : "Save my page"}
        </button>
      </div>
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}
    </form>
  );
}
