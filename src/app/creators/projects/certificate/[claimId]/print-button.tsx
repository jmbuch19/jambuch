"use client";

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} style={{ minHeight: 44, padding: "0 18px", borderRadius: 10, border: "1px solid var(--border-strong)", background: "var(--surface)", font: "inherit", cursor: "pointer" }}>
      Print or save as PDF
    </button>
  );
}
