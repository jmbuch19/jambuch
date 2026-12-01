"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { storedPricing } from "@/lib/creators/pricing";

// Provider rates, one form on the finance page (owner, 1 Dec 2026: "finance and credit usage control should be
// dynamic and can be tweaked as per latest terms of service provider companies"). ElevenLabs and Anthropic write to
// the same settings the quote reads (creators.pricing credit_usd_per_1000; creators.claude_prices models), so the
// quote and the finance report change together. Other providers are kept for the report (and for costing once an
// order uses them). Every change is recorded in creators.pricing.rates_history (who, when, from, to; the last 50).

export type RatesState = { status: "idle" | "error" | "done"; message?: string };
export type ProviderRate = { name: string; what: string; unit: string; usd_per_unit: number; checked_on: string };
export type RateChange = { at: string; by: string; what: string; from: string; to: string };

const now = () => new Date().toISOString();
const money = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) && n > 0 && n < 100_000 ? Math.round(n * 1_000_000) / 1_000_000 : null;
};
const day = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : now().slice(0, 10);
};
const short = (v: FormDataEntryValue | null, n: number) => String(v ?? "").trim().slice(0, n);

export async function saveRates(_prev: RatesState, form: FormData): Promise<RatesState> {
  const { user } = await requireAdmin();
  const db = adminClient();
  const [{ data: p }, { data: c }] = await Promise.all([
    db.from("settings").select("value").eq("key", "creators.pricing").maybeSingle(),
    db.from("settings").select("value").eq("key", "creators.claude_prices").maybeSingle(),
  ]);
  const pricing = storedPricing(p?.value) as ReturnType<typeof storedPricing> & {
    rates_checked?: Record<string, string>;
    rates_history?: RateChange[];
    other_providers?: ProviderRate[];
  };
  const claude = ((c?.value as Record<string, unknown> | null) ?? {}) as { models?: Record<string, { input: number; output: number }>; [k: string]: unknown };
  const changes: { what: string; from: string; to: string }[] = [];

  // ElevenLabs: entered as $ per 10,000 credits (how the plan is sold), stored per 1,000.
  const el = money(form.get("el_usd_per_10k"));
  if (el === null) return { status: "error", message: "ElevenLabs: enter a price in $ per 10,000 credits, more than 0." };
  if (Math.abs(el / 10 - pricing.credit_usd_per_1000) > 1e-9) changes.push({ what: "ElevenLabs $ per 10,000 credits", from: String(Math.round(pricing.credit_usd_per_1000 * 10 * 1e6) / 1e6), to: String(el) });
  pricing.credit_usd_per_1000 = el / 10;
  pricing.rates_checked = { ...(pricing.rates_checked ?? {}), elevenlabs: day(form.get("el_checked")), anthropic: day(form.get("an_checked")) };

  // Anthropic: one row per model; a ticked "remove" drops it; a filled new row adds one.
  const models: Record<string, { input: number; output: number }> = {};
  const rows = Number(form.get("an_rows") ?? 0);
  for (let i = 0; i <= rows; i++) {
    const id = short(form.get(`an_model_${i}`), 60);
    if (!id) continue;
    if (!/^claude-[a-z0-9-]+$/.test(id)) return { status: "error", message: `Anthropic: "${id}" is not a model id (like claude-opus-5-5).` };
    const old = claude.models?.[id];
    if (form.get(`an_remove_${i}`) === "yes") {
      if (old) changes.push({ what: `Anthropic ${id}`, from: `${old.input} / ${old.output}`, to: "removed" });
      continue;
    }
    const input = money(form.get(`an_in_${i}`));
    const output = money(form.get(`an_out_${i}`));
    if (input === null || output === null) return { status: "error", message: `Anthropic ${id}: enter $ per million tokens for input and output.` };
    if (!old || old.input !== input || old.output !== output)
      changes.push({ what: `Anthropic ${id} (in / out, $ per million tokens)`, from: old ? `${old.input} / ${old.output}` : "new", to: `${input} / ${output}` });
    models[id] = { input, output };
  }
  if (!Object.keys(models).length) return { status: "error", message: "Anthropic: keep at least one model; Saathi needs its price." };

  // Other providers: for the report now; for costing once an order uses them.
  const others: ProviderRate[] = [];
  const orows = Number(form.get("op_rows") ?? 0);
  for (let i = 0; i <= orows; i++) {
    const name = short(form.get(`op_name_${i}`), 40);
    if (!name) continue;
    const old = pricing.other_providers?.find((x) => x.name === name);
    if (form.get(`op_remove_${i}`) === "yes") {
      if (old) changes.push({ what: name, from: `$${old.usd_per_unit} per ${old.unit}`, to: "removed" });
      continue;
    }
    const usd = money(form.get(`op_usd_${i}`));
    const unit = short(form.get(`op_unit_${i}`), 40);
    if (usd === null || !unit) return { status: "error", message: `${name}: enter a unit and a $ price per unit.` };
    if (!old || old.usd_per_unit !== usd || old.unit !== unit) changes.push({ what: name, from: old ? `$${old.usd_per_unit} per ${old.unit}` : "new", to: `$${usd} per ${unit}` });
    others.push({ name, what: short(form.get(`op_what_${i}`), 80), unit, usd_per_unit: usd, checked_on: day(form.get(`op_checked_${i}`)) });
  }
  pricing.other_providers = others;

  const by = user.email ?? "admin";
  pricing.rates_history = [...changes.map((x) => ({ at: now(), by, ...x })), ...(pricing.rates_history ?? [])].slice(0, 50);
  const [a1, a2] = await Promise.all([
    db.from("settings").upsert({ key: "creators.pricing", value: pricing, updated_at: now() }),
    db.from("settings").upsert({ key: "creators.claude_prices", value: { ...claude, models }, updated_at: now() }),
  ]);
  if (a1.error || a2.error) return { status: "error", message: "Could not save the rates. Please try again." };
  revalidatePath("/admin/creators", "layout");
  return {
    status: "done",
    message: changes.length ? `Saved ${changes.length} change${changes.length === 1 ? "" : "s"}. Quotes and this report use the new rates now.` : "Saved; nothing changed.",
  };
}
