// While Saathi works (reading the story, writing the plan, checking): a small film reel turning, beside the line that
// says what is happening (owner, 1 Dec 2026: "an icon of reel or camera… to check the progress"). A generic reel, not
// the StudioSaathi logo (not approved yet). It stays still when the device asks for reduced motion.
import c from "../creators.module.css";

export default function Working({ text }: { text: string }) {
  return (
    <p className={c.working} role="status">
      <svg className={c.reel} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="24" cy="24" r="4" fill="currentColor" />
        {[0, 72, 144, 216, 288].map((deg) => (
          <circle key={deg} cx={24 + 11 * Math.cos((deg * Math.PI) / 180)} cy={24 + 11 * Math.sin((deg * Math.PI) / 180)} r="4.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
        ))}
      </svg>
      <span>{text}</span>
    </p>
  );
}
