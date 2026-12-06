import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { formatCell, hasPublished, tableConfig } from "@/lib/admin-tables";
import { saveRow } from "../../../actions";
import { nextChapterNumber } from "@/lib/chapter-numbers";
import ChapterNumberCheck, { type ChapterSlot } from "./chapter-number-check";
import CheckedTextarea from "./checked-textarea";
import ImageField from "./image-field";
import ItemActions from "./item-actions";
import a from "../../../admin.module.css";

export default async function EditRow({
  params,
  searchParams,
}: {
  params: Promise<{ table: string; id: string }>;
  searchParams: Promise<{ error?: string; work?: string }>;
}) {
  const { table, id: rawId } = await params;
  const { error, work: wantWork } = await searchParams;
  const id = decodeURIComponent(rawId);
  const cfg = tableConfig(table);
  if (!cfg) notFound();
  const isNew = id === "new";
  if (isNew && !cfg.canCreate) notFound();
  const { db } = await requireAdmin();

  let row: Record<string, unknown> = { published: true, sort_order: 0 };
  if (!isNew) {
    const { data } = await db.from(table).select("*").eq(cfg.key, id).maybeSingle();
    if (!data) notFound();
    row = data;
    // Opening an idea marks it read.
    if (table === "ideas" && !row.is_read) {
      await db.from("ideas").update({ is_read: true }).eq("id", id);
      row.is_read = true;
    }
  }

  // "ref" fields become a dropdown of the other table's rows.
  const fields = await Promise.all(
    cfg.fields.map(async (f) => {
      if (f.type !== "ref" || !f.ref) return f;
      const { data } = await db.from(f.ref.table).select(`id, ${f.ref.label}`).order(f.ref.label);
      const options = ((data ?? []) as unknown as Record<string, string>[]).map((r) => ({
        value: r.id,
        label: r[f.ref!.label],
      }));
      return { ...f, options };
    }),
  );
  const trashed = !isNew && row.deleted_at != null;

  // Chapters: every chapter number already taken, for the live duplicate warning.
  let slots: { chapters: ChapterSlot[]; works: Record<string, string> } | null = null;
  if (table === "chapters") {
    const { data } = await db
      .from("chapters")
      .select("id, work_id, number, section, title, deleted_at, updated_at")
      .order("updated_at", { ascending: false });
    const workField = fields.find((f) => f.name === "work_id");
    slots = {
      chapters: (data ?? []).map((c) => ({
        id: c.id,
        work_id: c.work_id,
        number: c.number,
        section: c.section,
        title: c.title,
        trashed: c.deleted_at != null,
      })),
      works: Object.fromEntries((workField?.options ?? []).map((o) => [o.value, o.label])),
    };
    // A new chapter starts in the book it was added from (the Library's "+ Add chapter"), else the book worked on
    // most recently, with that book's next chapter number, so the usual case needs no choosing.
    const asked = wantWork && slots.works[wantWork] ? wantWork : null;
    if (isNew && (asked || data?.length)) {
      const work = asked ?? data![0].work_id;
      row.work_id = work;
      row.number = nextChapterNumber(
        slots.chapters.filter((c) => c.work_id === work && c.number != null).map((c) => c.number as number),
      );
    }
  }

  // A chapter's way back is its own book in the Library.
  let back = { href: `/admin/${table}`, label: cfg.label };
  if (table === "chapters" && row.work_id) {
    const { data: w } = await db.from("works").select("id, slug, title, title_gu").eq("id", row.work_id as string).maybeSingle();
    if (w) back = { href: `/admin/library/${encodeURIComponent(w.slug || w.id)}`, label: w.title_gu || w.title };
  }

  return (
    <>
      <p className={a.crumb}>
        <Link href={back.href}>← {back.label}</Link>
      </p>
      <h1 className={a.title}>{isNew ? "Add new" : "Edit"}</h1>
      {trashed && (
        <p className={a.warn}>
          This item is in the Trash, so visitors can’t see it. <Link href="/admin/trash">Restore it from the Trash</Link>{" "}
          to use it again.
        </p>
      )}
      {error && (
        <p className={a.error} role="alert">
          {error}
        </p>
      )}

      <form action={saveRow.bind(null, table, id)} className={a.form}>
        {fields.map((f) => {
          const value = row[f.name];
          // Fields fixed once saved (like a chapter's part of the book) show as text when editing.
          if (f.readOnly || (f.lockAfterCreate && !isNew)) {
            if (isNew) return null;
            return (
              <div key={f.name} className={a.field}>
                {f.label}
                <div className={a.readOnly}>
                  {f.name === "email" && value ? (
                    <a href={`mailto:${value}`}>{String(value)}</a>
                  ) : (
                    formatCell(cfg, f.name, value, true) || "—"
                  )}
                </div>
                {f.lockAfterCreate && (
                  <small>Fixed once saved. To change it, delete this item and add it again.</small>
                )}
              </div>
            );
          }
          if (f.type === "bool") {
            return (
              <label key={f.name} className={a.check}>
                <input type="checkbox" name={f.name} defaultChecked={!!value} />
                <span>
                  {f.label}
                  {f.hint && <small>{f.hint}</small>}
                </span>
              </label>
            );
          }
          if (f.type === "image") {
            // A div, not a label: the field holds several buttons.
            return (
              <div key={f.name} className={a.field}>
                <span>{f.label}</span>
                <ImageField name={f.name} defaultValue={String(value ?? "")} folder={table} />
                {f.hint && <small>{f.hint}</small>}
              </div>
            );
          }
          return (
            <label key={f.name} className={a.field}>
              <span>
                {f.label}
                {f.required && " *"}
              </span>
              {f.type === "textarea" && f.checkText ? (
                <CheckedTextarea name={f.name} defaultValue={String(value ?? "")} rows={f.rows ?? 4} required={f.required} />
              ) : f.type === "textarea" ? (
                <textarea name={f.name} defaultValue={String(value ?? "")} rows={f.rows ?? 4} required={f.required} />
              ) : f.type === "select" || f.type === "ref" ? (
                <select name={f.name} defaultValue={String(value ?? f.options?.[0]?.value ?? "")}>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type === "int" ? "number" : f.type === "url" ? "url" : "text"}
                  name={f.name}
                  defaultValue={value == null ? "" : String(value)}
                  required={f.required}
                />
              )}
              {f.hint && <small>{f.hint}</small>}
              {slots && f.name === "number" && (
                <ChapterNumberCheck
                  chapters={slots.chapters}
                  works={slots.works}
                  currentId={isNew ? null : id}
                  currentSection={isNew ? null : ((row.section as string | null) ?? null)}
                />
              )}
            </label>
          );
        })}
        <div className={a.actions}>
          <button type="submit" className={a.primary}>
            Save
          </button>
          <Link href={back.href} className={a.secondary}>
            Cancel
          </Link>
        </div>
      </form>

      {!isNew && cfg.canDelete && !trashed && (
        <ItemActions table={table} id={id} published={hasPublished(cfg) ? row.published === true : null} />
      )}
    </>
  );
}
