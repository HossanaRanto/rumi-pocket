// Money helpers. Amounts arrive from Postgres numeric(18,2) as numbers.

export const COMMON_CURRENCIES = ["MGA", "EUR", "USD", "GBP", "CAD", "CHF", "MUR", "ZAR", "CNY", "JPY"] as const;

const nf = new Map<string, Intl.NumberFormat>();
function numberFormat(currency: string, decimals: number) {
  const key = `${currency}:${decimals}`;
  let f = nf.get(key);
  if (!f) {
    f = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    nf.set(key, f);
  }
  return f;
}

/** Ariary is shown without decimals; other currencies with 2. */
export function decimalsFor(currency: string) {
  return currency === "MGA" || currency === "JPY" ? 0 : 2;
}

export function formatAmount(value: number, currency: string, opts: { sign?: boolean; code?: boolean } = {}) {
  const { sign = false, code = true } = opts;
  const n = numberFormat(currency, decimalsFor(currency)).format(Math.abs(value));
  const prefix = value < 0 ? "−" : sign && value > 0 ? "+" : "";
  return code ? `${prefix}${n} ${currency === "MGA" ? "Ar" : currency}` : `${prefix}${n}`;
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export type Rates = Record<string, number>; // currency -> rate to base

/** Converts to the pocket's base currency. Returns null when no rate is set. */
export function toBase(amount: number, currency: string, base: string, rates: Rates): number | null {
  if (currency === base) return amount;
  const r = rates[currency];
  return r ? amount * r : null;
}

export function parseAmount(v: FormDataEntryValue | string | null | undefined): number | null {
  if (v == null) return null;
  const s = String(v).replace(/\s/g, "").replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? round2(n) : null;
}
