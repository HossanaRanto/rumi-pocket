// All dates are plain "YYYY-MM-DD" strings (no time zone drift).
// "Today" is computed in the app's time zone (Madagascar by default).

export const APP_TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || "Indian/Antananarivo";

export function todayISO(timeZone = APP_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function parseISO(d: string): Date {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: string, n: number): string {
  const x = parseISO(d);
  x.setUTCDate(x.getUTCDate() + n);
  return toISO(x);
}

export function monthStart(d: string): string {
  return d.slice(0, 7) + "-01";
}

export function addMonths(monthISO: string, n: number): string {
  const x = parseISO(monthStart(monthISO));
  x.setUTCMonth(x.getUTCMonth() + n);
  return toISO(x);
}

export function monthEnd(d: string): string {
  return addDays(addMonths(monthStart(d), 1), -1);
}

/** Monday of the week containing d. */
export function weekStart(d: string): string {
  const x = parseISO(d);
  const dow = (x.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(d, -dow);
}

export function yearStart(d: string): string {
  return d.slice(0, 4) + "-01-01";
}

export function isMonthParam(v: string | undefined): v is string {
  return !!v && /^\d{4}-\d{2}$/.test(v);
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(opts);
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" });
    fmtCache.set(key, f);
  }
  return f;
}

export const formatDate = (d: string) => fmt({ day: "numeric", month: "short", year: "numeric" }).format(parseISO(d));
export const formatDay = (d: string) => fmt({ weekday: "short", day: "numeric", month: "short" }).format(parseISO(d));
export const formatLongDay = (d: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(parseISO(d));
export const formatShortDate = (d: string) => fmt({ day: "numeric", month: "short" }).format(parseISO(d));
export const formatMonth = (d: string) => fmt({ month: "long", year: "numeric" }).format(parseISO(monthStart(d)));
export const formatMonthShort = (d: string) => fmt({ month: "short" }).format(parseISO(monthStart(d)));

export function formatWeek(start: string): string {
  const end = addDays(start, 6);
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}
