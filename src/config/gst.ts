// GST for Studio Saathi's paid services (the Creator's Space orders). The ONE place for tax settings: no GSTIN, rate,
// code or series may be written anywhere else in the code (owner's instruction, 1 Dec 2026). From the registration
// certificate (REG-06), valid from 1 Dec 2026. The GSTIN and the names are public; the full address goes on invoices
// only, never on a public page (public pages say "Ahmedabad, Gujarat").

export const SUPPLIER = {
  legal_name: "Jaydeep Manojkumar Buch",
  trade_name: "Digital Director",
  // Also registered: Edumeetup, EdusaathiAI, Naadvidya, PaisaJag, Fixmysite, NearDear, JayHatkesh, Vartavishva.
  service_name: "Studio Saathi", // not (yet) a registered trade name: the invoice line names Digital Director and the GSTIN
  gstin: "24AFAPB4568B1Z3",
  constitution: "Proprietorship",
  state: "Gujarat",
  state_code: "24",
  registered_from: "2026-12-01",
  // Invoices only.
  address: [
    "5, Kharidiya Flats, Floor 1, Jivraj Mehta Hospital Road",
    "opp. Hiren Apartments, Vasna",
    "Ahmedabad 380007, Gujarat, India",
  ],
  public_place: "Ahmedabad, Gujarat",
} as const;

// The supplier line on every invoice and credit note.
export const SUPPLIER_LINE = `${SUPPLIER.service_name} — a service of ${SUPPLIER.trade_name} (Proprietor: ${SUPPLIER.legal_name}) · GSTIN ${SUPPLIER.gstin}`;
// The footer of jambuch.in and vartavishva.in.
export const PUBLIC_GST_LINE = `${SUPPLIER.trade_name} · GSTIN ${SUPPLIER.gstin} · ${SUPPLIER.public_place}`;

export const GST_RATE = 18; // per cent
// The prices shown already include GST; the invoice works backwards: taxable value = price ÷ 1.18.
export const PRICES_INCLUDE_GST = true;

// TODO(owner): confirm with CA which code applies. Registered: 999612, 999613, 998432, 998433, 998431, 998314, 998313,
// 999293. Until then invoices print this placeholder.
export const SAC_CODE: string | null = null;
export const SAC_PLACEHOLDER = "To be confirmed";

// No LUT filed yet: a customer outside India pays IGST inside the same price. Once set, exports are zero-rated.
export const EXPORT_LUT_NUMBER: string | null = null;

export const INVOICE_PREFIX = "SS";
export const CREDIT_NOTE_PREFIX = "SSCN"; // numbered with the short year, SSCN/26-27/0001 (the 16-character limit)
// Razorpay test mode: its own series, never in the returns, so the real series has no gaps.
export const TEST_PREFIX = "TEST-";

// Above this order value the billing address is required (as for a GSTIN).
export const ADDRESS_REQUIRED_ABOVE_INR = 50_000;
// How long invoices and credit notes are kept (at least 8 years; never deleted with a request or an account).
export const KEEP_YEARS = 8;
