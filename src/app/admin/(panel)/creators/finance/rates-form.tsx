"use client";

import { useActionState } from "react";
import { saveRates, type ProviderRate, type RatesState } from "../rates-actions";
import a from "../../../admin.module.css";

// The provider rates, editable (owner, 1 Dec 2026). Each row has one blank line at the end to add a model or a
// provider; "remove" drops a row on save. ₹ figures use the day's dollar rate, shown beside each price.
export default function RatesForm({
  elUsdPer10k,
  elChecked,
  anChecked,
  models,
  others,
  rupeesPerUsd,
}: {
  elUsdPer10k: number;
  elChecked: string;
  anChecked: string;
  models: [string, { input: number; output: number }][];
  others: ProviderRate[];
  rupeesPerUsd: number;
}) {
  const [state, action, pending] = useActionState<RatesState, FormData>(saveRates, { status: "idle" });
  const inr = (usd: number) => `≈ ₹${(usd * rupeesPerUsd).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const anRows = [...models, ["", { input: 0, output: 0 }] as [string, { input: number; output: number }]];
  const opRows = [...others, { name: "", what: "", unit: "", usd_per_unit: 0, checked_on: "" }];

  return (
    <form action={action} className={a.form}>
      <input type="hidden" name="an_rows" value={anRows.length - 1} />
      <input type="hidden" name="op_rows" value={opRows.length - 1} />
      <div className={a.tableWrap}>
        <table className={a.table}>
          <thead>
            <tr>
              <th>Provider</th>
              <th>What it is for</th>
              <th>Price ($)</th>
              <th>Unit</th>
              <th>In ₹ today</th>
              <th>Checked on</th>
              <th>Remove</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>ElevenLabs</td>
              <td>voices, sound effects, music (credits)</td>
              <td>
                <input name="el_usd_per_10k" type="number" step="0.000001" min="0" defaultValue={elUsdPer10k} required style={{ width: 110 }} />
              </td>
              <td>per 10,000 credits</td>
              <td>{inr(elUsdPer10k)}</td>
              <td>
                <input name="el_checked" type="date" defaultValue={elChecked} />
              </td>
              <td>—</td>
            </tr>

            {anRows.map(([id, p], i) => (
              <tr key={`an${i}`}>
                <td>Anthropic</td>
                <td>
                  <input name={`an_model_${i}`} defaultValue={id} placeholder={id ? "" : "add a model, e.g. claude-sonnet-5-5"} style={{ width: 210 }} />
                </td>
                <td>
                  in <input name={`an_in_${i}`} type="number" step="0.000001" min="0" defaultValue={id ? p.input : ""} style={{ width: 80 }} /> · out{" "}
                  <input name={`an_out_${i}`} type="number" step="0.000001" min="0" defaultValue={id ? p.output : ""} style={{ width: 80 }} />
                </td>
                <td>per million tokens</td>
                <td>{id ? `${inr(p.input)} / ${inr(p.output)}` : ""}</td>
                <td>{i === 0 ? <input name="an_checked" type="date" defaultValue={anChecked} /> : null}</td>
                <td>{id ? <input type="checkbox" name={`an_remove_${i}`} value="yes" aria-label={`Remove ${id}`} /> : null}</td>
              </tr>
            ))}

            {opRows.map((o, i) => (
              <tr key={`op${i}`}>
                <td>
                  <input name={`op_name_${i}`} defaultValue={o.name} placeholder={o.name ? "" : "add a provider"} style={{ width: 120 }} />
                </td>
                <td>
                  <input name={`op_what_${i}`} defaultValue={o.what} placeholder={o.name ? "" : "e.g. pictures"} style={{ width: 170 }} />
                </td>
                <td>
                  <input name={`op_usd_${i}`} type="number" step="0.000001" min="0" defaultValue={o.name ? o.usd_per_unit : ""} style={{ width: 110 }} />
                </td>
                <td>
                  <input name={`op_unit_${i}`} defaultValue={o.unit} placeholder={o.name ? "" : "e.g. image"} style={{ width: 110 }} />
                </td>
                <td>{o.name ? inr(o.usd_per_unit) : ""}</td>
                <td>
                  <input name={`op_checked_${i}`} type="date" defaultValue={o.checked_on} />
                </td>
                <td>{o.name ? <input type="checkbox" name={`op_remove_${i}`} value="yes" aria-label={`Remove ${o.name}`} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={a.actions}>
        <button type="submit" className={a.primary} disabled={pending}>
          {pending ? "Saving…" : "Save rates"}
        </button>
        {state.status !== "idle" && <span className={state.status === "error" ? a.error : a.notice}>{state.message}</span>}
      </div>
    </form>
  );
}
