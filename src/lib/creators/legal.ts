import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { SUPPLIER } from "@/config/gst";

// The business named on the terms, the privacy page and invoices. Since the GST registration (1 Dec 2026) the name
// and GSTIN come from src/config/gst.ts, the one place for them; the settings row "creators.legal" (admin) keeps only
// the contact email. The full address is never shown on a public page: invoices only. Later the One Person Company
// replaces it; only the config changes.
export type Legal = { entity: string; gstin: string; place: string; contact_email: string };

export async function legalEntity(): Promise<Legal> {
  const { data } = await adminClient().from("settings").select("value").eq("key", "creators.legal").maybeSingle();
  const v = (data?.value ?? {}) as { contact_email?: string };
  return {
    entity: `${SUPPLIER.service_name}, a service of ${SUPPLIER.trade_name} (Proprietor: ${SUPPLIER.legal_name})`,
    gstin: SUPPLIER.gstin,
    place: SUPPLIER.public_place,
    contact_email: String(v.contact_email ?? ""),
  };
}

// "Studio Saathi, a service of Digital Director (Proprietor: …), GSTIN …, Ahmedabad, Gujarat".
export const legalLine = (l: Legal) => `${l.entity}, GSTIN ${l.gstin}, ${l.place}`;
