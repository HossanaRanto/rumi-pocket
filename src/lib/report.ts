import "server-only";
import { getBudgetItems, rollup } from "@/lib/budgets";
import { rootCategoryId } from "@/lib/categories";
import { getPocket, getSupabase } from "@/lib/data";
import { addDays, addMonths, formatMonth, monthEnd, todayISO, weekStart } from "@/lib/dates";
import { buildSchedule } from "@/lib/debtSchedule";
import { formatAmount, toBase } from "@/lib/money";
import { getTransactions } from "@/lib/queries";
import { isIncome, isSpending, type Tx } from "@/lib/types";

/** Everything the monthly report shows. Plain data, so the page, the PDF and the slides share it. */
export type MonthlyReport = {
  pocketName: string;
  base: string;
  month: string;
  monthLabel: string;
  periodEnd: string;
  generatedOn: string;
  partial: boolean;

  summary: {
    income: number;
    spending: number;
    kept: number;
    savingsRate: number | null;
    prevIncome: number;
    prevSpending: number;
    avgSpending3m: number;
  };
  netWorth: { start: number; end: number; change: number; platforms: { name: string; currency: string; color: string | null; start: number; end: number; endInBase: number; purpose: string }[] };
  categories: { name: string; color: string | null; amount: number; share: number; prev: number }[];
  topExpenses: { date: string; description: string; category: string; amount: number }[];

  budgets: {
    platform: string;
    currency: string;
    planned: number;
    actual: number;
    lines: { name: string; planned: number; actual: number; unplanned: boolean; over: number; sub: boolean; fromLimit: boolean }[];
  }[];
  budgetTotals: { planned: number; actual: number; over: number; unplanned: number; linesOver: number; linesTotal: number };

  debts: {
    counterparty: string;
    direction: "borrowed" | "lent";
    currency: string;
    paidThisMonth: number;
    remaining: number;
    status: "settled" | "on track" | "behind" | "ahead" | "no plan";
    behind: number;
    next: { date: string; amount: number } | null;
  }[];
  debtTotals: { repaid: number; collected: number; owed: number; owedToYou: number };

  saving: {
    movedToSavings: number;
    movedToInvestment: number;
    savingsBalance: number;
    investmentBalance: number;
    emergencyMonths: number | null;
    emergencyGoalMonths: number;
    saveGoalPct: number;
  };

  tracking: { untracked: number; found: number; untrackedShare: number; fixed: boolean };
  cash: { name: string; currency: string; limit: number | null; weeks: { week: string; spent: number }[] }[];
  expected: { received: number; receivedCount: number; late: { title: string; amount: number; date: string }[] };

  score: { total: number; grade: string; parts: { label: string; score: number; weight: number; detail: string }[] };
  wins: string[];
  actions: string[];
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export async function getMonthlyReport(pocketId: string, month: string): Promise<MonthlyReport> {
  const supabase = await getSupabase();
  const pocket = await getPocket(pocketId);
  const today = todayISO();
  const mEnd = monthEnd(month);
  const periodEnd = mEnd < today ? mEnd : today;
  const B = pocket.baseCurrency;
  const fmt = (v: number) => formatAmount(v, B);

  const [txs, prevTxs, histTxs, afterTxs, debtsRes, debtBalRes, planRes, budgetsRes, expectedRes, closingRes] = await Promise.all([
    getTransactions(pocketId, month, mEnd),
    getTransactions(pocketId, addMonths(month, -1), addDays(month, -1)),
    getTransactions(pocketId, addMonths(month, -3), addDays(month, -1)),
    // Everything after the month, to work balances back to the month's end.
    mEnd < today ? getTransactions(pocketId, addDays(mEnd, 1), today) : Promise.resolve([] as Tx[]),
    supabase
      .from("debts")
      .select("id, direction, counterparty, currency, principal, closed, repay_method, repay_amount, repay_percent, repay_months, repay_start")
      .eq("pocket_id", pocketId),
    supabase.from("debt_balances").select("debt_id, settled, remaining").eq("pocket_id", pocketId),
    supabase.from("pocket_plans").select("save_goal_pct, emergency_months").eq("pocket_id", pocketId).maybeSingle(),
    supabase.from("budgets").select("id, platform_id").eq("pocket_id", pocketId).eq("month", month),
    supabase.from("expected_payments").select("title, amount, expected_on, platform_id, status").eq("pocket_id", pocketId).lte("expected_on", periodEnd),
    supabase.from("month_closings").select("month").eq("pocket_id", pocketId).eq("month", month).maybeSingle(),
  ]);

  const plat = new Map(pocket.platforms.map((p) => [p.id, p]));
  const debtCur = new Map((debtsRes.data ?? []).map((d) => [d.id, d.currency]));
  const inBase = (v: number, c: string) => toBase(v, c, B, pocket.rates) ?? 0;
  const txBase = (t: Tx) => {
    const c = t.platformId ? plat.get(t.platformId)?.currency : t.debtId ? debtCur.get(t.debtId) : undefined;
    return c ? inBase(t.amount, c) : 0;
  };
  const totals = (list: Tx[]) => {
    let income = 0;
    let spending = 0;
    for (const t of list) {
      if (isIncome(t)) income += txBase(t);
      if (isSpending(t)) spending -= txBase(t);
    }
    return { income, spending };
  };

  // --- Summary --------------------------------------------------------------
  const now = totals(txs);
  const prev = totals(prevTxs);
  const hist = totals(histTxs);
  const kept = now.income - now.spending;
  const summary = {
    income: now.income,
    spending: now.spending,
    kept,
    savingsRate: now.income > 0 ? kept / now.income : null,
    prevIncome: prev.income,
    prevSpending: prev.spending,
    avgSpending3m: hist.spending / 3,
  };

  // --- Net worth --------------------------------------------------------------
  const sumBy = (list: Tx[]) => {
    const m = new Map<string, number>();
    for (const t of list) if (t.platformId) m.set(t.platformId, (m.get(t.platformId) ?? 0) + t.amount);
    return m;
  };
  const after = sumBy(afterTxs);
  const during = sumBy(txs);
  const platforms = pocket.platforms
    .filter((p) => !p.archived || (during.get(p.id) ?? 0) !== 0)
    .map((p) => {
      const end = p.balance - (after.get(p.id) ?? 0);
      const start = end - (during.get(p.id) ?? 0);
      return { name: p.name, currency: p.currency, color: p.color, start, end, endInBase: inBase(end, p.currency), startInBase: inBase(start, p.currency), purpose: p.purpose };
    });
  const nwStart = platforms.reduce((a, p) => a + p.startInBase, 0);
  const nwEnd = platforms.reduce((a, p) => a + p.endInBase, 0);

  // --- Categories --------------------------------------------------------------
  const catName = (id: string) =>
    id === "__fees" ? "Transfer fees" : id === "__untracked" ? "Untracked (found by counting)" : id === "__none" ? "No category" : pocket.categories.find((c) => c.id === id)?.name ?? "Other";
  const catColor = (id: string) => pocket.categories.find((c) => c.id === id)?.color ?? null;
  const catKey = (t: Tx) => (t.kind === "transfer_fee" ? "__fees" : t.kind === "adjustment" ? "__untracked" : rootCategoryId(pocket.categories, t.categoryId) ?? "__none");
  const byCat = new Map<string, number>();
  const byCatPrev = new Map<string, number>();
  for (const t of txs) if (isSpending(t)) byCat.set(catKey(t), (byCat.get(catKey(t)) ?? 0) - txBase(t));
  for (const t of prevTxs) if (isSpending(t)) byCatPrev.set(catKey(t), (byCatPrev.get(catKey(t)) ?? 0) - txBase(t));
  const categories = [...byCat.entries()]
    .map(([id, amount]) => ({ name: catName(id), color: catColor(id), amount, share: now.spending > 0 ? amount / now.spending : 0, prev: byCatPrev.get(id) ?? 0 }))
    .sort((a, b) => b.amount - a.amount);

  const topExpenses = txs
    .filter((t) => t.kind === "expense")
    .map((t) => ({
      date: t.occurredOn,
      description: t.description || "Expense",
      category: t.categoryId ? pocket.categories.find((c) => c.id === t.categoryId)?.name ?? "" : "",
      amount: -txBase(t),
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  // --- Budgets -------------------------------------------------------------------
  const budgetRows = budgetsRes.data ?? [];
  const { items } = await getBudgetItems(budgetRows.map((b) => b.id));
  const budgets = budgetRows.map((b) => {
    const p = plat.get(b.platform_id);
    const r = rollup(items.get(b.id) ?? []);
    return {
      platform: p?.name ?? "Budget",
      currency: p?.currency ?? B,
      planned: r.planned,
      actual: r.actual,
      // Main lines, each followed by its sub-expenses.
      lines: r.tree.flatMap((l) => [
        { name: l.name, planned: l.planned, actual: l.actual, unplanned: l.planned === 0 && l.actual > 0, over: Math.max(l.actual - l.planned, 0), sub: false, fromLimit: false },
        ...l.children.map((c) => ({ name: c.name, planned: c.planned, actual: c.actual, // Taken out of the main line's amount, so not unplanned.
          unplanned: c.planned === 0 && c.actual > 0 && l.ownPlanned === 0, over: Math.max(c.actual - c.planned, 0), sub: true, fromLimit: c.planned === 0 && l.ownPlanned > 0 })),
      ]),
    };
  });
  let bPlanned = 0;
  let bActual = 0;
  let bOver = 0;
  let bUnplanned = 0;
  let linesOver = 0;
  let linesTotal = 0;
  for (const b of budgets) {
    bPlanned += inBase(b.planned, b.currency);
    bActual += inBase(b.actual, b.currency);
    for (const l of b.lines) {
      if (l.sub) continue;
      linesTotal++;
      if (l.unplanned) bUnplanned += inBase(l.actual, b.currency);
      else if (l.over > 0) {
        linesOver++;
        bOver += inBase(l.over, b.currency);
      }
    }
  }

  // --- Debts ----------------------------------------------------------------------
  const bal = new Map((debtBalRes.data ?? []).map((d) => [d.debt_id!, { settled: Number(d.settled), remaining: Number(d.remaining) }]));
  const paidIn = new Map<string, number>();
  for (const t of txs) {
    if (!t.debtId || (t.kind !== "debt_repaid" && t.kind !== "debt_collected" && !(t.kind === "expense" && !t.platformId))) continue;
    const v = t.kind === "expense" ? 0 : Math.abs(t.debtAmount ?? t.amount);
    paidIn.set(t.debtId, (paidIn.get(t.debtId) ?? 0) + v);
  }
  const debts: MonthlyReport["debts"] = [];
  let repaid = 0;
  let collected = 0;
  let owed = 0;
  let owedToYou = 0;
  for (const d of debtsRes.data ?? []) {
    const principal = Number(d.principal);
    const { settled, remaining } = bal.get(d.id) ?? { settled: 0, remaining: principal };
    const paid = paidIn.get(d.id) ?? 0;
    if (remaining <= 0 && paid === 0) continue;
    let status: MonthlyReport["debts"][number]["status"] = remaining <= 0 ? "settled" : "no plan";
    let behind = 0;
    let next: { date: string; amount: number } | null = null;
    if (remaining > 0 && d.repay_method !== "flexible") {
      const sch = buildSchedule(
        principal,
        {
          method: d.repay_method,
          amount: d.repay_amount == null ? null : Number(d.repay_amount),
          percent: d.repay_percent == null ? null : Number(d.repay_percent),
          months: d.repay_months,
          start: d.repay_start,
        },
        settled,
        periodEnd,
      );
      behind = sch.behind;
      status = sch.behind > 0 ? "behind" : sch.ahead > 0 ? "ahead" : "on track";
      next = sch.next ? { date: sch.next.date, amount: sch.next.amount } : null;
    }
    const dir = d.direction as "borrowed" | "lent";
    if (dir === "borrowed") {
      repaid += inBase(paid, d.currency);
      owed += inBase(Math.max(remaining, 0), d.currency);
    } else {
      collected += inBase(paid, d.currency);
      owedToYou += inBase(Math.max(remaining, 0), d.currency);
    }
    debts.push({ counterparty: d.counterparty, direction: dir, currency: d.currency, paidThisMonth: paid, remaining: Math.max(remaining, 0), status, behind, next });
  }

  // --- Saving ------------------------------------------------------------------------
  let movedToSavings = 0;
  let movedToInvestment = 0;
  for (const t of txs) {
    if (t.kind !== "transfer_in" && t.kind !== "transfer_out") continue;
    const p = t.platformId ? plat.get(t.platformId) : null;
    if (!p || p.purpose === "spending") continue;
    if (p.purpose === "savings") movedToSavings += txBase(t);
    else movedToInvestment += txBase(t);
  }
  const savingsBalance = platforms.filter((p) => p.purpose === "savings").reduce((a, p) => a + p.endInBase, 0);
  const investmentBalance = platforms.filter((p) => p.purpose === "investment").reduce((a, p) => a + p.endInBase, 0);
  const monthlyNeed = Math.max(summary.avgSpending3m, now.spending, 1);
  const emergencyGoalMonths = Number(planRes.data?.emergency_months ?? 3);
  const saveGoalPct = Number(planRes.data?.save_goal_pct ?? 20);
  const saving = {
    movedToSavings,
    movedToInvestment,
    savingsBalance,
    investmentBalance,
    emergencyMonths: now.spending > 0 || summary.avgSpending3m > 0 ? savingsBalance / monthlyNeed : null,
    emergencyGoalMonths,
    saveGoalPct,
  };

  // --- Tracking accuracy -----------------------------------------------------------------
  let untracked = 0;
  let found = 0;
  for (const t of txs) {
    if (t.kind !== "adjustment") continue;
    const v = txBase(t);
    if (v < 0) untracked -= v;
    else found += v;
  }
  const tracking = { untracked, found, untrackedShare: now.spending > 0 ? untracked / now.spending : 0, fixed: !!closingRes.data };

  // --- Cash weeks ------------------------------------------------------------------------
  const cash = pocket.platforms
    .filter((p) => p.kind === "cash" && !p.archived)
    .map((p) => {
      const weeks: { week: string; spent: number }[] = [];
      for (let w = weekStart(month); w <= mEnd; w = addDays(w, 7)) {
        const to = addDays(w, 6);
        const spent = txs.filter((t) => t.platformId === p.id && isSpending(t) && t.occurredOn >= w && t.occurredOn <= to).reduce((a, t) => a - t.amount, 0);
        weeks.push({ week: w, spent });
      }
      return { name: p.name, currency: p.currency, limit: p.weeklyLimit, weeks };
    });

  // --- Expected payments --------------------------------------------------------------------
  const exp = expectedRes.data ?? [];
  const receivedRows = exp.filter((e) => e.status === "received" && e.expected_on >= month);
  const expected = {
    received: receivedRows.reduce((a, e) => a + inBase(Number(e.amount), plat.get(e.platform_id)?.currency ?? B), 0),
    receivedCount: receivedRows.length,
    late: exp
      .filter((e) => e.status === "pending" && e.expected_on < periodEnd)
      .map((e) => ({ title: e.title, amount: inBase(Number(e.amount), plat.get(e.platform_id)?.currency ?? B), date: e.expected_on })),
  };

  // --- Score ----------------------------------------------------------------------------------
  const goal = saveGoalPct / 100;
  const rate = summary.savingsRate ?? 0;
  const parts: MonthlyReport["score"]["parts"] = [];
  parts.push({
    label: "Saving",
    weight: 30,
    score: summary.income > 0 ? clamp(goal > 0 ? (rate / goal) * 100 : rate > 0 ? 100 : 50) : kept >= 0 ? 60 : 20,
    detail: summary.savingsRate == null ? "No income recorded this month." : `You kept ${pct(rate)} of your income; your goal is ${saveGoalPct}%.`,
  });
  if (budgets.length) {
    const overShare = bPlanned > 0 ? (bOver + bUnplanned) / bPlanned : 1;
    parts.push({
      label: "Budget discipline",
      weight: 25,
      score: clamp(100 - overShare * 200),
      detail: `${linesOver} of ${linesTotal} lines went over plan; ${fmt(bOver)} over and ${fmt(bUnplanned)} unplanned.`,
    });
  } else {
    parts.push({ label: "Budget discipline", weight: 25, score: 40, detail: "No budget this month: planning is the first lever." });
  }
  const behindDebts = debts.filter((d) => d.status === "behind");
  parts.push({
    label: "Debts",
    weight: 15,
    score: debts.some((d) => d.direction === "borrowed" && d.remaining > 0) || behindDebts.length ? clamp(100 - behindDebts.length * 35) : 100,
    detail: behindDebts.length ? `${behindDebts.length} debt(s) behind schedule.` : debts.length ? "Every debt with a plan is on schedule." : "No open debts.",
  });
  parts.push({
    label: "Tracking",
    weight: 15,
    score: clamp(100 - tracking.untrackedShare * 300),
    detail: untracked > 0 ? `${fmt(untracked)} went missing without a record (${pct(tracking.untrackedShare)} of spending).` : "Every expense was recorded.",
  });
  parts.push({
    label: "Safety net",
    weight: 15,
    score: saving.emergencyMonths == null ? 50 : clamp((saving.emergencyMonths / Math.max(emergencyGoalMonths, 0.5)) * 100),
    detail:
      saving.emergencyMonths == null
        ? "Not enough spending history yet."
        : `Savings cover ${saving.emergencyMonths.toFixed(1)} months of spending; the goal is ${emergencyGoalMonths}.`,
  });
  const total = Math.round(parts.reduce((a, p) => a + p.score * p.weight, 0) / parts.reduce((a, p) => a + p.weight, 0));
  const grade = total >= 85 ? "Excellent" : total >= 70 ? "Good" : total >= 50 ? "Fair" : "Needs attention";

  // --- Wins and next actions -------------------------------------------------------------------
  const wins: string[] = [];
  const actions: string[] = [];
  if (summary.savingsRate != null && rate >= goal) wins.push(`You kept ${pct(rate)} of your income (${fmt(kept)}), above your ${saveGoalPct}% goal.`);
  if (prev.spending > 0 && now.spending < prev.spending * 0.95) wins.push(`Spending fell ${pct(1 - now.spending / prev.spending)} from last month.`);
  if (budgets.length && linesOver === 0 && bUnplanned === 0) wins.push("Every budget line stayed within plan.");
  if (movedToSavings + movedToInvestment > 0) wins.push(`You moved ${fmt(movedToSavings + movedToInvestment)} to savings and investment.`);
  if (debts.some((d) => d.paidThisMonth > 0 && d.direction === "borrowed")) wins.push(`You repaid ${fmt(repaid)} of debt.`);
  if (untracked === 0 && now.spending > 0) wins.push("No money went missing: every expense was recorded.");

  if (summary.income > 0 && rate < goal) {
    const gap = goal * summary.income - kept;
    const biggest = categories.find((c) => !c.name.startsWith("Untracked") && c.name !== "Transfer fees");
    actions.push(
      `To reach your ${saveGoalPct}% goal you needed to keep ${fmt(gap)} more.` +
        (biggest ? ` ${biggest.name} is your biggest spending (${fmt(biggest.amount)}); a 10% cut saves ${fmt(biggest.amount * 0.1)}.` : ""),
    );
  }
  if (summary.income > 0 && kept < 0) actions.push(`You spent ${fmt(-kept)} more than you earned. Cover it from savings on purpose, not by accident, and plan the next month lower.`);
  const overLines = budgets
    .flatMap((b) => b.lines.filter((l) => !l.sub && !l.unplanned && l.over > 0).map((l) => ({ ...l, currency: b.currency })))
    .sort((a, b) => inBase(b.over, b.currency) - inBase(a.over, a.currency))
    .slice(0, 3);
  if (overLines.length)
    actions.push(`Over plan: ${overLines.map((l) => `${l.name} (+${formatAmount(l.over, l.currency)})`).join(", ")}. Raise these plans to what they really cost, or set a cap.`);
  if (bUnplanned > 0 && bPlanned > 0 && bUnplanned / bPlanned > 0.1) {
    const names = budgets.flatMap((b) => b.lines.filter((l) => l.unplanned).map((l) => l.name)).slice(0, 4);
    actions.push(`${pct(bUnplanned / bPlanned)} of the plan went to unplanned expenses (${names.join(", ")}). Add lines for the ones that come back every month.`);
  }
  if (!budgets.length) actions.push("Plan next month: one budget per platform you spend from, starting with rent, food, transport and debts.");
  if (tracking.untrackedShare > 0.05) actions.push(`${fmt(untracked)} went untracked. Log cash right after paying, and count your cash every week.`);
  if (!tracking.fixed && mEnd <= today) actions.push("Do the month-end fix so next month starts from true balances.");
  for (const d of behindDebts.slice(0, 2)) actions.push(`Catch up with ${d.counterparty}: ${formatAmount(d.behind, d.currency)} late.`);
  if (saving.emergencyMonths != null && saving.emergencyMonths < emergencyGoalMonths) {
    const missing = (emergencyGoalMonths - saving.emergencyMonths) * monthlyNeed;
    actions.push(`Your emergency fund needs ${fmt(missing)} more to cover ${emergencyGoalMonths} months. ${fmt(missing / 6)} a month gets you there in 6 months.`);
  }
  const rising = categories.filter((c) => !["No category", "Transfer fees", "Untracked (found by counting)"].includes(c.name) && c.prev > 0 && c.amount > c.prev * 1.25 && c.amount - c.prev > now.spending * 0.03).slice(0, 2);
  for (const c of rising) actions.push(`${c.name} rose ${pct(c.amount / c.prev - 1)} from last month (from ${fmt(c.prev)} to ${fmt(c.amount)}). Check what changed.`);
  const none = categories.find((c) => c.name === "No category");
  if (none && none.share > 0.25) actions.push(`${pct(none.share)} of spending has no category. Give expenses a category so the report can tell you where to cut.`);
  if (expected.late.length) actions.push(`Chase money that's late: ${expected.late.map((e) => e.title).slice(0, 3).join(", ")}.`);
  if (!actions.length) actions.push("Keep the same rhythm next month, and consider raising your savings goal by a few points.");

  return {
    pocketName: pocket.name,
    base: B,
    month,
    monthLabel: formatMonth(month),
    periodEnd,
    generatedOn: today,
    partial: mEnd > today,
    summary,
    netWorth: { start: nwStart, end: nwEnd, change: nwEnd - nwStart, platforms: platforms.map((p) => ({ name: p.name, currency: p.currency, color: p.color, start: p.start, end: p.end, endInBase: p.endInBase, purpose: p.purpose })) },
    categories,
    topExpenses,
    budgets,
    budgetTotals: { planned: bPlanned, actual: bActual, over: bOver, unplanned: bUnplanned, linesOver, linesTotal },
    debts,
    debtTotals: { repaid, collected, owed, owedToYou },
    saving,
    tracking,
    cash,
    expected,
    score: { total, grade, parts },
    wins,
    actions,
  };
}
