import "server-only";
import { getSupabase } from "@/lib/data";
import { monthEnd, todayISO } from "@/lib/dates";
import { buildSchedule, type RepayMethod } from "@/lib/debtSchedule";

/** A repayment you have to make in a given month, for a debt you borrowed. */
export type DebtDue = {
  debtId: string;
  counterparty: string;
  platformId: string | null; // the debt's usual "paid from" platform
  currency: string;
  date: string;
  amount: number; // what this payment is for
  paid: number; // how much of it is already paid
  status: "paid" | "partial" | "late" | "due" | "upcoming";
  label: string; // "Payment 2 of 4" or "Due date"
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Repayments due in the month starting `month` (YYYY-MM-01), for open and settled borrowed debts.
 * Scheduled debts give their instalments for that month; others give what's left on their due date.
 */
export async function getDebtDues(pocketId: string, month: string): Promise<DebtDue[]> {
  const supabase = await getSupabase();
  const mEnd = monthEnd(month);
  const today = todayISO();
  const [{ data: debts }, { data: balances }] = await Promise.all([
    supabase
      .from("debts")
      .select("id, counterparty, currency, principal, due_on, closed, repay_method, repay_amount, repay_percent, repay_months, repay_start, repay_platform_id")
      .eq("pocket_id", pocketId)
      .eq("direction", "borrowed"),
    supabase.from("debt_balances").select("debt_id, settled, remaining").eq("pocket_id", pocketId),
  ]);
  const bal = new Map((balances ?? []).map((b) => [b.debt_id!, { settled: Number(b.settled), remaining: Number(b.remaining) }]));

  const out: DebtDue[] = [];
  for (const d of debts ?? []) {
    const principal = Number(d.principal);
    const { settled, remaining } = bal.get(d.id) ?? { settled: 0, remaining: principal };
    const base = { debtId: d.id, counterparty: d.counterparty, platformId: d.repay_platform_id, currency: d.currency };

    if ((d.repay_method as RepayMethod) !== "flexible") {
      const schedule = buildSchedule(
        principal,
        {
          method: d.repay_method,
          amount: d.repay_amount == null ? null : Number(d.repay_amount),
          percent: d.repay_percent == null ? null : Number(d.repay_percent),
          months: d.repay_months,
          start: d.repay_start,
        },
        settled,
        today,
      );
      const total = schedule.installments.length;
      for (const i of schedule.installments) {
        if (i.date < month || i.date > mEnd) continue;
        out.push({ ...base, date: i.date, amount: i.amount, paid: i.paid, status: i.status, label: `Payment ${i.n} of ${total}` });
      }
      continue;
    }

    // No schedule: the whole rest is due on the due date (if it falls in this month).
    if (!d.due_on || d.due_on < month || d.due_on > mEnd) continue;
    if (d.closed || remaining <= 0) {
      out.push({ ...base, date: d.due_on, amount: principal, paid: principal, status: "paid", label: "Due date" });
      continue;
    }
    out.push({
      ...base,
      date: d.due_on,
      amount: round2(remaining),
      paid: 0,
      status: d.due_on < today ? "late" : d.due_on === today ? "due" : "upcoming",
      label: "Due date",
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
