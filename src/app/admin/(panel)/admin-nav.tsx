"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import a from "../admin.module.css";

export type NavGroup = { title: string | null; links: { href: string; label: string; badge?: number }[] };

// The admin menu in groups (docs/admin-ui-plan.md phase 4): each group folds; the page you are on is marked; a badge
// shows only where something waits.
export default function AdminNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  const on = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));
  return (
    <nav className={a.sideNav} aria-label="Admin">
      {groups.map((g) =>
        g.title ? (
          <details key={g.title} className={a.navGroup} open>
            <summary>{g.title}</summary>
            {g.links.map((l) => (
              <NavLink key={l.href} {...l} current={on(l.href)} />
            ))}
          </details>
        ) : (
          g.links.map((l) => <NavLink key={l.href} {...l} current={on(l.href)} />)
        ),
      )}
    </nav>
  );
}

function NavLink({ href, label, badge, current }: { href: string; label: string; badge?: number; current: boolean }) {
  return (
    <Link href={href} className={current ? a.navOn : undefined} aria-current={current ? "page" : undefined}>
      {label}
      {!!badge && <span className={a.navBadge}>{badge}</span>}
    </Link>
  );
}
