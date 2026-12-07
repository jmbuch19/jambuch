"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SearchHit } from "@/lib/admin-search";
import { adminSearch } from "../search-action";
import type { NavGroup } from "./admin-nav";
import a from "../admin.module.css";

// Ctrl+K (⌘K on a Mac) opens one search box for the whole admin (docs/admin-ui-plan.md phase 6): the menu's pages,
// then books, chapters (by number, "65" or "૬૫", or by title), invites, ideas and the other tables.
export default function CommandSearch({ groups }: { groups: NavGroup[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<SearchHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const asked = useRef(0);
  const [mac, setMac] = useState(false);

  const pages: SearchHit[] = groups.flatMap((g) =>
    g.links.map((l) => ({ group: "Pages", label: l.label, sub: g.title ?? undefined, href: l.href })),
  );
  const needle = q.trim().toLowerCase();
  const pageHits = needle
    ? pages.filter((p) => `${p.label} ${p.sub ?? ""}`.toLowerCase().includes(needle))
    : pages;
  const hits = [...pageHits, ...rows];

  const open = () => {
    dialog.current?.showModal();
    input.current?.select();
  };

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform));
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Ask the server a moment after typing stops; an older answer arriving late is ignored.
  useEffect(() => {
    const term = q.trim();
    const n = ++asked.current;
    if (!term) {
      setRows([]);
      setBusy(false);
      return;
    }
    setBusy(true);
    const t = setTimeout(() => {
      adminSearch(term)
        .then((r) => n === asked.current && setRows(r))
        .catch(() => n === asked.current && setRows([]))
        .finally(() => n === asked.current && setBusy(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => setActive(0), [q, rows]);

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    // The chapter editor marks unsaved text; moving away by search asks first, as closing the tab does.
    if (document.querySelector("[data-unsaved='true']") && !confirm("You have unsaved changes. Leave this page?")) return;
    dialog.current?.close();
    setQ("");
    router.push(hit.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(hits[active]);
    }
  };

  useEffect(() => {
    document.getElementById(`cmdk-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <>
      <button type="button" className={a.searchOpen} onClick={open}>
        <span>Search</span>
        <kbd>{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <dialog
        ref={dialog}
        className={a.cmdk}
        aria-label="Search the admin"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="A chapter number, a title, a name…"
          aria-label="Search"
          aria-controls="cmdk-list"
          aria-activedescendant={hits.length ? `cmdk-${active}` : undefined}
          autoComplete="off"
        />
        <ul id="cmdk-list" role="listbox" className={a.cmdkList}>
          {hits.map((h, i) => (
            <li key={`${h.group}-${h.href}-${i}`}>
              {(i === 0 || hits[i - 1].group !== h.group) && <span className={a.cmdkGroup}>{h.group}</span>}
              <button
                type="button"
                id={`cmdk-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? a.cmdkOn : undefined}
                onMouseMove={() => setActive(i)}
                onClick={() => go(h)}
              >
                <span>{h.label}</span>
                {h.sub && <small>{h.sub}</small>}
              </button>
            </li>
          ))}
        </ul>
        <p className={a.cmdkFoot}>
          {busy ? "Searching…" : needle && !hits.length ? "Nothing found." : "↑↓ to move · Enter to open · Esc to close"}
        </p>
      </dialog>
    </>
  );
}
