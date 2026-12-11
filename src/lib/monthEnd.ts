import "server-only";
import { getPocket, getSupabase } from "@/lib/data";
import { addMonths, monthEnd, todayISO } from "@/lib/dates";
import { toBase } from "@/lib/money";

export type FixRow = {
  platformId: string;
  /** What the app expects on the fix day, before any fix for this month. */
  expected: number;
  /** Real balance entered last time this month was fixed. */
  counted: number | null;
  diff: number | null;
};

export type MonthClosing = { month: string; fixedOn: string; note: string | null; totalInBase: number; untrackedInBase: number };

/** The month a fix is most likely for: this month from the 25th, otherwise last month. */
export function defaultFixMonth(today = todayISO()) {
  const thisMonth = today.slice(0, 8) + "01";
  return Number(today.slice(8, 10)) >= 25 ? thisMonth : addMonths(thisMonth, -1);
}

/** The fix is dated on the month's last day, or today while the month is still running. */
export function fixDateFor(month: string, today = todayISO()) {
  const end = monthEnd(month);
  return end < today ? end : today;
}

export async function getMonthEnd(pocketId: string, month: string) {
  const supabase = await getSupabase();
  const pocket = await getPocket(pocketId);
  const fixedOn = fixDateFor(month);

  const [{ data: closing }, { data: fixes }, { data: later }] = await Promise.all([
    supabase.from("month_closings").select("month, fixed_on, note").eq("pocket_id", pocketId).eq("month", month).maybeSingle(),
    supabase.from("balance_fixes").select("platform_id, counted, diff, transaction_id").eq("pocket_id", pocketId).eq("month", month),
    supabase.from("transactions").select("id, platform_id, amount").eq("pocket_id", pocketId).gt("occurred_on", fixedOn).not("platform_id", "is", null),
  ]);

  const fixBy = new Map((fixes ?? []).map((f) => [f.platform_id, f]));
  const fixTxIds = new Set((fixes ?? []).map((f) => f.transaction_id).filter(Boolean));
  const afterFix = new Map<string, number>();
  for (const t of later ?? []) {
    if (fixTxIds.has(t.id)) continue;
    afterFix.set(t.platform_id!, (afterFix.get(t.platform_id!) ?? 0) + Number(t.amount));
  }

  const rows: FixRow[] = pocket.platforms
    .filter((p) => !p.archived)
    .map((p) => {
      const f = fixBy.get(p.id);
      // Balance on the fix day, without this month's earlier fix (so fixing again starts from the app's view).
      const earlierFix = f?.transaction_id ? Number(f.diff) : 0;
      return {
        platformId: p.id,
        expected: p.balance - (afterFix.get(p.id) ?? 0) - earlierFix,
        counted: f ? Number(f.counted) : null,
        diff: f ? Number(f.diff) : null,
      };
    });

  return { pocket, month, fixedOn, closing: closing ? { fixedOn: closing.fixed_on, note: closing.note } : null, rows };
}

/** Past month-end fixes with their totals in the pocket's report currency, most recent first. */
export async function getClosingHistory(pocketId: string, limit = 12): Promise<MonthClosing[]> {
  const supabase = await getSupabase();
  const pocket = await getPocket(pocketId);
  const [{ data: closings }, { data: fixes }] = await Promise.all([
    supabase.from("month_closings").select("month, fixed_on, note").eq("pocket_id", pocketId).order("month", { ascending: false }).limit(limit),
    supabase.from("balance_fixes").select("month, platform_id, diff").eq("pocket_id", pocketId),
  ]);
  const cur = new Map(pocket.platforms.map((p) => [p.id, p.currency]));
  return (closings ?? []).map((c) => {
    let total = 0;
    let untracked = 0;
    for (const f of fixes ?? []) {
      if (f.month !== c.month) continue;
      const v = toBase(Number(f.diff), cur.get(f.platform_id) ?? pocket.baseCurrency, pocket.baseCurrency, pocket.rates) ?? 0;
      total += v;
      if (v < 0) untracked += -v;
    }
    return { month: c.month, fixedOn: c.fixed_on, note: c.note, totalInBase: total, untrackedInBase: untracked };
  });
}
