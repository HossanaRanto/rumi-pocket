/**
 * Savings plan: project everyday-spending money day by day to the end of the
 * month, then work out how much can be set aside *now* without the balance
 * ever dropping below a safety floor.
 *
 * Key idea: money set aside today lowers every future day's balance by the
 * same amount, so the most you can move safely is (lowest future balance − floor).
 * All amounts are in the pocket's base currency.
 */
import { addDays, monthEnd } from "./dates";
import { decimalsFor } from "./money";

export type PlanSettings = {
  safetyFloor: number | null; // null = automatic (one week of usual spending)
  saveGoalPct: number;
  investSharePct: number;
  emergencyMonths: number;
};

export const DEFAULT_PLAN: PlanSettings = { safetyFloor: null, saveGoalPct: 20, investSharePct: 30, emergencyMonths: 3 };

export type PlanEventKind = "income" | "budget" | "debt";
export type PlanEvent = { date: string; label: string; amount: number; kind: PlanEventKind; detail?: string };

export type PlanInput = {
  today: string;
  currency: string;
  spendingBalance: number;
  savingsBalance: number;
  investBalance: number;
  /** Dated money in (+) and out (−) between today and month end. */
  events: PlanEvent[];
  /** Budget money still to spend with no date: spread evenly over the days left. */
  spreadSpending: number;
  /** Usual spending outside the budget, per day. */
  dailySpending: number;
  avgMonthlySpending: number;
  incomeThisMonth: number;
  setAsideThisMonth: number;
  settings: PlanSettings;
};

export type PlanPoint = { date: string; balance: number; after: number; events: PlanEvent[] };

export type PlanResult = {
  monthEnd: string;
  daysLeft: number;
  floor: number;
  floorIsAuto: boolean;
  startBalance: number;
  series: PlanPoint[];
  low: { date: string; balance: number };
  endBalance: number;
  /** The most you can move out today and still never go under the floor. */
  safeNow: number;
  goal: number;
  setAsideThisMonth: number;
  goalRemaining: number;
  /** What the plan suggests moving now: the safe part of what's left of the goal. */
  recommended: number;
  split: { emergency: number; savings: number; investment: number };
  /** Safe money beyond the goal. */
  extra: number;
  emergencyTarget: number;
  emergencyGap: number;
  /** How far under the floor the month dips if nothing changes (0 when it doesn't). */
  shortfall: number;
  /** What's left of the goal that isn't safe to move this month. */
  goalGap: number;
  /** Extra money that becomes safe to set aside once each payment arrives. */
  arrivals: { date: string; label: string; amount: number; unlocks: number }[];
};

/** Round down to a tidy amount: 1 000 Ar steps for large ariary sums, whole units otherwise. */
export function niceDown(v: number, currency: string) {
  if (v <= 0) return 0;
  if (decimalsFor(currency) === 0) {
    const step = v >= 10_000 ? 1000 : 100;
    return Math.floor(v / step) * step;
  }
  return v >= 100 ? Math.floor(v) : Math.floor(v * 100) / 100;
}

export function buildPlan(input: PlanInput): PlanResult {
  const { today, currency: cur, settings } = input;
  const end = monthEnd(today);

  const days: string[] = [];
  for (let d = today; d <= end; d = addDays(d, 1)) days.push(d);
  const n = days.length;

  const floorIsAuto = settings.safetyFloor == null;
  const floor = floorIsAuto ? niceDown((input.avgMonthlySpending / 30.4) * 7, cur) : settings.safetyFloor!;

  const byDay = new Map<string, PlanEvent[]>();
  for (const e of input.events) {
    const d = e.date < today ? today : e.date > end ? null : e.date;
    if (!d) continue;
    byDay.set(d, [...(byDay.get(d) ?? []), { ...e, date: d }]);
  }
  const perDay = input.spreadSpending / n + input.dailySpending;

  // Balance at the end of each day.
  let bal = input.spendingBalance;
  const balances = days.map((d) => {
    const evs = byDay.get(d) ?? [];
    bal += evs.reduce((a, e) => a + e.amount, 0) - perDay;
    return bal;
  });

  // Lowest point, counting "right now" too.
  let low = { date: today, balance: input.spendingBalance };
  balances.forEach((b, i) => {
    if (b < low.balance) low = { date: days[i], balance: b };
  });

  const safeNow = niceDown(low.balance - floor, cur);
  const goal = Math.max(0, (input.incomeThisMonth * settings.saveGoalPct) / 100);
  const goalRemaining = Math.max(0, goal - input.setAsideThisMonth);
  const recommended = niceDown(Math.min(safeNow, goalRemaining), cur);

  const emergencyTarget = input.avgMonthlySpending * settings.emergencyMonths;
  const emergencyGap = Math.max(0, emergencyTarget - input.savingsBalance);
  const emergency = Math.round(Math.min(recommended, emergencyGap) * 100) / 100;
  const rest = recommended - emergency;
  const investment = niceDown((rest * settings.investSharePct) / 100, cur);
  const savings = rest - investment;

  // Each payment unlocks whatever stays above the floor from that day on, beyond what's safe now.
  const arrivals: PlanResult["arrivals"] = [];
  for (let i = 0; i < n; i++) {
    for (const e of byDay.get(days[i]) ?? []) {
      if (e.amount <= 0) continue;
      const lowFrom = Math.min(...balances.slice(i));
      const unlocks = niceDown(lowFrom - floor - safeNow, cur);
      if (unlocks > 0) arrivals.push({ date: days[i], label: e.label, amount: e.amount, unlocks });
    }
  }

  return {
    monthEnd: end,
    daysLeft: n,
    floor,
    floorIsAuto,
    startBalance: input.spendingBalance,
    series: days.map((d, i) => ({ date: d, balance: balances[i], after: balances[i] - recommended, events: byDay.get(d) ?? [] })),
    low,
    endBalance: balances[n - 1] ?? input.spendingBalance,
    safeNow,
    goal,
    setAsideThisMonth: input.setAsideThisMonth,
    goalRemaining,
    recommended,
    split: { emergency, savings, investment },
    extra: Math.max(0, safeNow - recommended),
    emergencyTarget,
    emergencyGap,
    shortfall: Math.max(0, floor - low.balance),
    goalGap: Math.max(0, goalRemaining - safeNow),
    arrivals,
  };
}
