import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { TABLES } from "@/lib/admin-tables";
import { loadToday } from "@/lib/admin-today";
import BookCard from "./library/book-card";
import a from "../admin.module.css";
import l from "./library/library.module.css";

// Today: what needs you first, then the books, then the counts (docs/admin-ui-plan.md phase 4).
export default async function Today() {
  const { db } = await requireAdmin();
  const shown = TABLES.filter((t) => !t.ownPage);
  const [today, counts, trashCounts] = await Promise.all([
    loadToday(db),
    Promise.all(
      shown.map(async (t) => {
        let q = db.from(t.table).select("*", { count: "exact", head: true });
        if (t.canDelete) q = q.is("deleted_at", null);
        const { count } = await q;
        return count ?? 0;
      }),
    ),
    Promise.all(
      TABLES.filter((t) => t.canDelete).map(async (t) => {
        const { count } = await db.from(t.table).select("*", { count: "exact", head: true }).not("deleted_at", "is", null);
        return count ?? 0;
      }),
    ),
  ]);
  const inTrash = trashCounts.reduce((n, c) => n + c, 0);
  const date = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

  return (
    <>
      <h1 className={a.title}>Today</h1>
      <p className={a.intro}>{date}</p>

      <h2 className={l.group}>Needs you</h2>
      {today.items.length ? (
        <ul className={l.rows}>
          {today.items.map((it) => (
            <li key={it.text} className={l.todayRow}>
              <i className={`${l.dot} ${it.tone === "urgent" ? l.urgent : l.warn}`} />
              <span className="gu">{it.text}</span>
              <Link href={it.href} className={a.secondary}>
                {it.action}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className={l.rows}>
          <li className={l.emptyRow}>Nothing needs you right now.</li>
        </ul>
      )}

      <h2 className={l.group} style={{ marginTop: 28 }}>
        Books
      </h2>
      <div className={l.books}>
        {today.books.map((b) => (
          <BookCard key={b.id} book={b} />
        ))}
      </div>

      <h2 className={l.group} style={{ marginTop: 28 }}>
        Everything
      </h2>
      <div className={a.tiles}>
        {shown.map((t, i) => (
          <Link key={t.table} href={t.table === "chapters" ? "/admin/library" : `/admin/${t.table}`} className={a.tile}>
            <span className={a.tileCount}>{counts[i]}</span>
            <span>{t.label}</span>
          </Link>
        ))}
        <Link href="/admin/trash" className={a.tile}>
          <span className={a.tileCount}>{inTrash}</span>
          <span>Trash</span>
        </Link>
      </div>
    </>
  );
}
