import type { Metadata } from "next";
import { unassignedLeft } from "@/lib/budgetMath";
import { getBudgetItems, rollup } from "@/lib/budgets";
import { getPocket, getSupabase } from "@/lib/data";
import { addDays, addMonths, monthEnd, monthStart, todayISO } from "@/lib/dates";
import { toBase } from "@/lib/money";
import { buildPlan, DEFAULT_PLAN, type PlanEvent, type PlanSettings } from "@/lib/plan";
import { getTransactions } from "@/lib/queries";
import { isIncome, isSpending } from "@/lib/types";
import { PlanView, type BudgetLine } from "./PlanView";
import { amountsDueUntil, buildSchedule } from "@/lib/debtSchedule";

export const metadata: Metadata = { title: "Savings plan" };

export default async function PlanPage({ params }: PageProps<"/p/[pocketId]/plan">) {
  const { pocketId } = await params;
  const pocket = await getPocket(pocketId);
  const supabase = await getSupabase();
  const B = pocket.baseCurrency;
  const today = todayISO();
  const mStart = monthStart(today);
  const mEnd = monthEnd(today);

  const active = pocket.platforms.filter((p) => !p.archived);
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const spending = active.filter((p) => p.purpose === "spending");
  const spendingIds = new Set(spending.map((p) => p.id));
  const putAsideIds = new Set(active.filter((p) => p.purpose !== "spending").map((p) => p.id));

  // Amounts in a currency without a rate are left out; the page lists those currencies.
  const missingRates = new Set<string>();
  const inBase = (amount: number, currency: string) => {
    const v = toBase(amount, currency, B, pocket.rates);
    if (v == null) missingRates.add(currency);
    return v ?? 0;
  };
  const platformBase = (amount: number, platformId: string | null) => {
    const p = platformId ? byId.get(platformId) : undefined;
    return p ? inBase(amount, p.currency) : 0;
  };
  const sumBalances = (purpose: string) =>
    active.filter((p) => p.purpose === purpose).reduce((a, p) => a + inBase(p.balance, p.currency), 0);

  const historyFrom = addMonths(mStart, -3);
  const [planRes, expectedRes, budgetsRes, debtsRes, debtBalRes, history, thisMonth] = await Promise.all([
    supabase.from("pocket_plans").select("*").eq("pocket_id", pocketId).maybeSingle(),
    supabase
      .from("expected_payments")
      .select("id, title, payer, amount, expected_on, platform_id")
      .eq("pocket_id", pocketId)
      .eq("status", "pending")
      .lte("expected_on", mEnd)
      .order("expected_on"),
    supabase.from("budgets").select("id, platform_id").eq("pocket_id", pocketId).eq("month", mStart),
    supabase.from("debts").select("id, direction, counterparty, currency, due_on, principal, repay_method, repay_amount, repay_percent, repay_months, repay_start").eq("pocket_id", pocketId).eq("closed", false),
    supabase.from("debt_balances").select("debt_id, remaining").eq("pocket_id", pocketId),
    getTransactions(pocketId, historyFrom, addDays(mStart, -1)),
    getTransactions(pocketId, mStart, mEnd),
  ]);

  const settings: PlanSettings = planRes.data
    ? {
        safetyFloor: planRes.data.safety_floor == null ? null : Number(planRes.data.safety_floor),
        saveGoalPct: Number(planRes.data.save_goal_pct),
        investSharePct: Number(planRes.data.invest_share_pct),
        emergencyMonths: Number(planRes.data.emergency_months),
      }
    : DEFAULT_PLAN;

  const events: PlanEvent[] = [];
  const late: { label: string; amount: number; date: string }[] = [];

  // Money expected on everyday platforms. Late payments are left out: the plan shouldn't count on them.
  for (const e of expectedRes.data ?? []) {
    if (!spendingIds.has(e.platform_id)) continue;
    const amount = platformBase(Number(e.amount), e.platform_id);
    if (e.expected_on < today) late.push({ label: e.title, amount, date: e.expected_on });
    else events.push({ date: e.expected_on, label: e.title, amount, kind: "income", detail: e.payer ?? undefined });
  }

  // What's left to pay on this month's budgets (everyday platforms only).
  const budgets = (budgetsRes.data ?? []).filter((b) => spendingIds.has(b.platform_id));
  const { items } = await getBudgetItems(budgets.map((b) => b.id));
  let spreadSpending = 0;
  const budgetLines: BudgetLine[] = [];
  for (const b of budgets) {
    const platform = byId.get(b.platform_id)!;
    for (const parent of rollup(items.get(b.id) ?? []).tree) {
      const leaves = parent.children.length
        ? [
            ...parent.children.map((c) => ({ ...c, name: `${parent.name} › ${c.name}`, plannedOn: c.plannedOn ?? parent.plannedOn })),
            // What sub-expenses leave of the line's own amount.
            { ...parent, planned: unassignedLeft({ planned: parent.ownPlanned, actual: parent.ownActual }, parent.children), actual: 0 },
          ]
        : [parent];
      for (const l of leaves) {
        const left = Math.max(0, l.planned - l.actual);
        if (left <= 0) continue;
        const amount = inBase(left, platform.currency);
        budgetLines.push({ id: l.id, name: l.name, platform: platform.name, remaining: amount, dated: !!l.plannedOn, budgetId: b.id });
        if (l.plannedOn) events.push({ date: l.plannedOn, label: l.name, amount: -amount, kind: "budget", detail: platform.name });
        else spreadSpending += amount;
      }
    }
  }
  budgetLines.sort((a, b) => b.remaining - a.remaining);

  // Money you borrowed that's due this month: scheduled instalments (late ones count today),
  // or the whole rest on the due date for debts without a schedule.
  const remaining = new Map((debtBalRes.data ?? []).map((d) => [d.debt_id!, Number(d.remaining)]));
  for (const d of debtsRes.data ?? []) {
    if (d.direction !== "borrowed") continue;
    const left = remaining.get(d.id) ?? 0;
    if (left <= 0) continue;
    if (d.repay_method !== "flexible") {
      const principal = Number(d.principal);
      const plan = {
        method: d.repay_method,
        amount: d.repay_amount == null ? null : Number(d.repay_amount),
        percent: d.repay_percent == null ? null : Number(d.repay_percent),
        months: d.repay_months,
        start: d.repay_start,
      };
      const schedule = buildSchedule(principal, plan, principal - left, today);
      for (const due of amountsDueUntil(schedule, today, mEnd))
        events.push({ date: due.date, label: `Repay ${d.counterparty} (monthly payment)`, amount: -inBase(due.amount, d.currency), kind: "debt" });
      continue;
    }
    if (!d.due_on || d.due_on > mEnd) continue;
    events.push({ date: d.due_on < today ? today : d.due_on, label: `Repay ${d.counterparty}`, amount: -inBase(left, d.currency), kind: "debt" });
  }

  // Usual spending from history: everything on everyday platforms; "outside the budget" drives the daily estimate.
  const cashWithLimit = new Set(spending.filter((p) => p.kind === "cash" && p.weeklyLimit != null).map((p) => p.id));
  const monthsWithData = new Set(history.map((t) => t.occurredOn.slice(0, 7))).size;
  let histSpending = 0;
  let histUnbudgeted = 0;
  for (const t of history) {
    if (!t.platformId || !spendingIds.has(t.platformId) || !isSpending(t)) continue;
    const v = -platformBase(t.amount, t.platformId);
    histSpending += v;
    if (!(t.kind === "expense" && t.budgetItemId) && !cashWithLimit.has(t.platformId)) histUnbudgeted += v;
  }
  let avgMonthlySpending: number;
  let dailySpending: number;
  if (monthsWithData > 0) {
    avgMonthlySpending = histSpending / monthsWithData;
    dailySpending = histUnbudgeted / (monthsWithData * 30.4);
  } else {
    // New pocket: use this month so far.
    const elapsed = Math.max(1, Number(today.slice(8, 10)));
    let spent = 0;
    let unbudgeted = 0;
    for (const t of thisMonth) {
      if (!t.platformId || !spendingIds.has(t.platformId) || !isSpending(t) || t.occurredOn > today) continue;
      const v = -platformBase(t.amount, t.platformId);
      spent += v;
      if (!(t.kind === "expense" && t.budgetItemId) && !cashWithLimit.has(t.platformId)) unbudgeted += v;
    }
    avgMonthlySpending = (spent / elapsed) * 30.4;
    dailySpending = unbudgeted / elapsed;
  }
  // Cash with a weekly limit: plan on spending the limit.
  for (const id of cashWithLimit) {
    const p = byId.get(id)!;
    dailySpending += inBase(p.weeklyLimit!, p.currency) / 7;
  }

  // This month's income (received and still expected) and what's already been set aside.
  let incomeThisMonth = 0;
  let setAsideThisMonth = 0;
  for (const t of thisMonth) {
    if (isIncome(t)) incomeThisMonth += platformBase(t.amount, t.platformId);
    if (t.kind === "transfer_in" && t.platformId && putAsideIds.has(t.platformId)) setAsideThisMonth += platformBase(t.amount, t.platformId);
  }
  for (const e of expectedRes.data ?? []) if (e.expected_on >= mStart) incomeThisMonth += platformBase(Number(e.amount), e.platform_id);

  const plan = buildPlan({
    today,
    currency: B,
    spendingBalance: sumBalances("spending"),
    savingsBalance: sumBalances("savings"),
    investBalance: sumBalances("investment"),
    events,
    spreadSpending,
    dailySpending,
    avgMonthlySpending,
    incomeThisMonth,
    setAsideThisMonth,
    settings,
  });

  return (
    <PlanView
      pocket={pocket}
      plan={plan}
      settings={settings}
      budgetLines={budgetLines}
      late={late}
      dailySpending={dailySpending}
      spreadSpending={spreadSpending}
      incomeThisMonth={incomeThisMonth}
      savingsBalance={sumBalances("savings")}
      investBalance={sumBalances("investment")}
      missingRates={[...missingRates]}
      avgMonthlySpending={avgMonthlySpending}
    />
  );
}
