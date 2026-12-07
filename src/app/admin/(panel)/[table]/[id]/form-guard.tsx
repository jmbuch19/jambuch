"use client";

import { useEffect, useRef, useState } from "react";
import a from "../../../admin.module.css";

// In the save bar: says when the form has unsaved changes, and asks before leaving the page with them
// (docs/admin-ui-plan.md phase 5).
export default function FormGuard() {
  const mark = useRef<HTMLSpanElement>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const form = mark.current?.closest("form");
    if (!form) return;
    const onInput = () => setDirty(true);
    const onSubmit = (e: Event) => {
      // A submit another check cancelled (the audio guard) keeps the changes marked.
      if (!e.defaultPrevented) setDirty(false);
    };
    form.addEventListener("input", onInput);
    form.addEventListener("change", onInput);
    form.addEventListener("submit", onSubmit);
    return () => {
      form.removeEventListener("input", onInput);
      form.removeEventListener("change", onInput);
      form.removeEventListener("submit", onSubmit);
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return (
    <span ref={mark} className={a.dirtyNote} aria-live="polite" data-unsaved={dirty ? "true" : undefined}>
      {dirty ? "Unsaved changes" : ""}
    </span>
  );
}
