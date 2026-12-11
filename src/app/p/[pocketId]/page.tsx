import type { Metadata } from "next";
import { getCurrentUser, getPocket, getSupabase } from "@/lib/data";
import { addDays, addMonths, monthEnd, monthStart, todayISO, weekStart, yearStart } from "@/lib/dates";
import { getBudgetsForMonth } from "@/lib/budgets";
import { toBase } from "@/lib/money";
import { getTransactions } from "@/lib/queries";
import { rootCategoryId } from "@/lib/categories";
import { isIncome, isSpending } from "@/lib/types";
import { DashboardView, type DashboardData, type Period } from "./DashboardView";

export const metadata: Metadata = { title: "Dashboard" };

function range(period: Period, anchor: string) {
  if (period === "week") {
    const from = weekStart(anchor);
    return { from, to: addDays(from, 6), prevFrom: addDays(from, -7), prevTo: addDays(from, -1) };
  }
  if (period === "year") {
    const from = yearStart(anchor);
    const to = `${from.slice(0, 4)}-12-31`;
    const prevFrom = `${Number(from.slice(0, 4)) - 1}-01-01`;
    return { from, to, prevFrom, prevTo: `${prevFrom.slice(0, 4)}-12-31` };
  }
  const from = monthStart(anchor);
  return { from, to: monthEnd(from), prevFrom: addMonths(from, -1), prevTo: addDays(from, -1) };
}

export default async function DashboardPage({ params, searchParams }: PageProps<"/p/[pocketId]">) {
  const { pocketId } = await params;
  const sp = await searchParams;
  const period: Period = sp.period === "week" || sp.period === "year" ? sp.period : "month";
  const today = todayISO();
  const anchor = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const r = range(period, anchor);

  const pocket = await getPocket(pocketId);
  const supabase = await getSupabase();
  const thisMonth = monthStart(period === "month" ? r.from : today);

  const [txs, prevTxs, budgets, expectedRes, debtsRes, debtBalRes] = await Promise.all([
    getTransactions(pocketId, r.from, r.to),
    getTransactions(pocketId, r.prevFrom, r.prevTo),
    getBudgetsForMonth(pocketId, thisMonth),
    supabase
      .from("expected_payments")
      .select("id, title, payer, amount, expected_on, platform_id")
      .eq("pocket_id", pocketId)
      .eq("status", "pending")
      .lte("expected_on", addDays(today, 30))
      .order("expected_on")
      .limit(6),
    supabase.from("debts").select("id, direction, counterparty, currency, due_on").eq("pocket_id", pocketId).eq("closed", false),
    supabase.from("debt_balances").select("debt_id, remaining").eq("pocket_id", pocketId),
  ]);

  const cur = new Map(pocket.platforms.map((p) => [p.id, p.currency]));
  // Amounts in a currency with no rate set are left out of totals (the view says which).
  const base = (amount: number, platformId: string | null, fallbackCurrency?: string) => {
    const c = platformId ? cur.get(platformId) : fallbackCurrency;
    return c ? toBase(amount, c, pocket.baseCurrency, pocket.rates) ?? 0 : 0;
  };

  // Debt currency for "paid by lender" expenses with no platform.
  const debtCurrency = new Map((debtsRes.data ?? []).map((d) => [d.id, d.currency]));
  const amountInBase = (t: (typeof txs)[number]) => base(t.amount, t.platformId, t.debtId ? debtCurrency.get(t.debtId) : undefined);

  const sum = (list: typeof txs) => {
    let income = 0;
    let spending = 0;
    for (const t of list) {
      if (isIncome(t)) income += amountInBase(t);
      if (isSpending(t)) spending -= amountInBase(t);
    }
    return { income, spending };
  };
  const now = sum(txs);
  const prev = sum(prevTxs);

  // Time buckets
  const buckets: { key: string; income: number; spending: number }[] = [];
  if (period === "year") {
    for (let m = 0; m < 12; m++) buckets.push({ key: addMonths(r.from, m), income: 0, spending: 0 });
  } else {
    for (let d = r.from; d <= r.to; d = addDays(d, 1)) buckets.push({ key: d, income: 0, spending: 0 });
  }
  const bucketOf = (d: string) => (period === "year" ? monthStart(d) : d);
  const bucketIndex = new Map(buckets.map((b, i) => [b.key, i]));

  const byCategory = new Map<string, number>();
  const top: DashboardData["topExpenses"] = [];
  for (const t of txs) {
    const v = amountInBase(t);
    const i = bucketIndex.get(bucketOf(t.occurredOn));
    if (isIncome(t) && i != null) buckets[i].income += v;
    if (isSpending(t)) {
      if (i != null) buckets[i].spending -= v;
      const key =
        t.kind === "transfer_fee" ? "__fees" : t.kind === "adjustment" ? "__untracked" : rootCategoryId(pocket.categories, t.categoryId) ?? "__none";
      byCategory.set(key, (byCategory.get(key) ?? 0) - v);
      top.push({ id: t.id, description: t.description, occurredOn: t.occurredOn, amount: -v, categoryId: t.categoryId, platformId: t.platformId });
    }
  }
  top.sort((a, b) => b.amount - a.amount);

  const remaining = new Map((debtBalRes.data ?? []).map((d) => [d.debt_id!, Number(d.remaining)]));
  const debts = (debtsRes.data ?? []).map((d) => ({
    id: d.id,
    direction: d.direction,
    counterparty: d.counterparty,
    currency: d.currency,
    dueOn: d.due_on,
    remaining: remaining.get(d.id) ?? 0,
  }));

  const cashPlatforms = pocket.platforms.filter((p) => p.kind === "cash" && !p.archived);
  const cashWeekFrom = weekStart(today);
  const cashTx = cashPlatforms.length ? await getTransactions(pocketId, cashWeekFrom, addDays(cashWeekFrom, 6)) : [];
  const cash = cashPlatforms.map((p) => ({
    id: p.id,
    name: p.name,
    currency: p.currency,
    limit: p.weeklyLimit,
    spent: cashTx.filter((t) => t.platformId === p.id && isSpending(t)).reduce((a, t) => a - t.amount, 0),
    balance: p.balance,
  }));

  const data: DashboardData = {
    period,
    anchor,
    today,
    from: r.from,
    to: r.to,
    income: now.income,
    spending: now.spending,
    prevIncome: prev.income,
    prevSpending: prev.spending,
    series: buckets,
    byCategory: [...byCategory.entries()].map(([id, amount]) => ({ id, amount })).sort((a, b) => b.amount - a.amount),
    topExpenses: top.slice(0, 6),
    budgets,
    budgetMonth: thisMonth,
    expected: (expectedRes.data ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      payer: e.payer,
      amount: Number(e.amount),
      expectedOn: e.expected_on,
      platformId: e.platform_id,
    })),
    debts,
    cash,
    txCount: txs.length,
  };

  const user = await getCurrentUser();
  return <DashboardView pocket={pocket} data={data} userName={user.fullName} />;
}
