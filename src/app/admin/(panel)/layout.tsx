import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { TABLES } from "@/lib/admin-tables";
import { loadBadges } from "@/lib/admin-today";
import AdminNav, { type NavGroup } from "./admin-nav";
import CommandSearch from "./command-search";
import LogoMark from "../../logo-mark";
import { signOut } from "../login/actions";
import a from "../admin.module.css";

export const metadata: Metadata = { title: "Admin · jambuch.in", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user, db } = await requireAdmin();
  const badges = await loadBadges(db).catch(() => ({ ideas: 0, courtyard: 0, creators: 0 }));
  const table = (name: string) => TABLES.find((t) => t.table === name);
  const link = (name: string, label?: string) => ({ href: `/admin/${name}`, label: label ?? table(name)?.label ?? name });
  const SITE = ["desk_now", "projects", "reading", "workshop", "recordings", "notebook", "books", "site_text"];
  const placed = new Set(["works", "chapters", "ideas", ...SITE]);
  // Any table not placed above still appears, under Site, so nothing goes missing when a table is added.
  const rest = TABLES.filter((t) => !t.ownPage && !placed.has(t.table)).map((t) => link(t.table));
  const groups: NavGroup[] = [
    { title: null, links: [{ href: "/admin", label: "Today" }] },
    {
      title: "Translations",
      links: [
        { href: "/admin/library", label: "Chapters" },
        link("works", "Book details"),
        { href: "/admin/audio", label: "Listening" },
        { href: "/admin/podcast", label: "Podcast" },
      ],
    },
    { title: "Site", links: [...SITE.filter((t) => table(t)).map((t) => link(t)), ...rest] },
    {
      title: "Community",
      links: [
        { ...link("ideas"), badge: badges.ideas },
        { href: "/admin/courtyard", label: "Courtyard invites", badge: badges.courtyard },
        { href: "/admin/readers", label: "Readers" },
        { href: "/admin/listeners", label: "Listeners" },
      ],
    },
    { title: null, links: [{ href: "/admin/creators", label: "Creator’s Space", badge: badges.creators }] },
    {
      title: "System",
      links: [
        { href: "/admin/trash", label: "Trash" },
        { href: "/admin/log", label: "Delete log" },
      ],
    },
  ];
  return (
    <div className={a.shell}>
      <aside className={a.side}>
        <Link href="/admin" className={a.logo}>
          <LogoMark size={26} />
          <span className={a.word}>
            jambuch<span>.</span> admin
          </span>
        </Link>
        <CommandSearch groups={groups} />
        <AdminNav groups={groups} />
        <div className={a.sideFoot}>
          <a href="/" target="_blank" rel="noopener noreferrer">
            View site ↗
          </a>
          <span>{user.email}</span>
          <form action={signOut}>
            <button type="submit" className={a.linkButton}>
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className={a.main}>{children}</main>
    </div>
  );
}
