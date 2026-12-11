/**
 * Debt repayment schedules (pure, no I/O).
 *
 * A plan turns a debt into monthly instalments. Payments are applied to the
 * instalments in order, so the schedule shows what's paid, what's late and what's next.
 */

export type RepayMethod = "flexible" | "fixed" | "percent" | "installments";

export const REPAY_METHOD_LABEL: Record<RepayMethod, string> = {
  flexible: "No schedule",
  fixed: "Fixed amount each month",
  percent: "Percentage of the total each month",
  installments: "Split over a number of months",
};

export type RepayPlan = {
  method: RepayMethod;
  amount: number | null; // fixed
  percent: number | null; // percent
  months: number | null; // installments
  start: string | null; // first payment date (YYYY-MM-DD)
};

export type Installment = {
  n: number; // 1-based
  date: string;
  amount: number;
  paid: number; // how much of this instalment the payments cover
  status: "paid" | "partial" | "late" | "due" | "upcoming";
};

export type Schedule = {
  installments: Installment[];
  perMonth: number | null; // typical instalment
  lastDate: string | null; // when the debt is fully paid if the plan is followed
  dueSoFar: number; // what the plan expected by today
  behind: number; // dueSoFar − settled, when positive
  ahead: number; // settled − dueSoFar, when positive
  next: { date: string; amount: number } | null;
};

const MAX_INSTALLMENTS = 600;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Same day in a later month, clamped to that month's last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonthsKeepDay(dateISO: string, months: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** The planned monthly amount, before the last (smaller) instalment. */
export function instalmentAmount(principal: number, plan: RepayPlan): number | null {
  switch (plan.method) {
    case "fixed":
      return plan.amount && plan.amount > 0 ? round2(plan.amount) : null;
    case "percent":
      return plan.percent && plan.percent > 0 ? round2((principal * plan.percent) / 100) : null;
    case "installments":
      return plan.months && plan.months > 0 ? round2(principal / plan.months) : null;
    default:
      return null;
  }
}

/** Instalment dates and amounts for the whole debt (without payments applied). */
export function planInstallments(principal: number, plan: RepayPlan): { date: string; amount: number }[] {
  const per = instalmentAmount(principal, plan);
  if (!per || !plan.start || principal <= 0) return [];
  const out: { date: string; amount: number }[] = [];
  let left = round2(principal);
  // "Split over N months": exactly N instalments, the last one absorbs rounding.
  const count = plan.method === "installments" && plan.months ? plan.months : MAX_INSTALLMENTS;
  for (let i = 0; i < count && left > 0; i++) {
    const isLast = plan.method === "installments" ? i === count - 1 : per >= left;
    const amount = isLast ? left : per;
    out.push({ date: addMonthsKeepDay(plan.start, i), amount: round2(amount) });
    left = round2(left - amount);
  }
  return out;
}

/** Apply what's been settled so far to the plan, as of `today`. */
export function buildSchedule(principal: number, plan: RepayPlan, settled: number, today: string): Schedule {
  const raw = planInstallments(principal, plan);
  let pool = Math.max(settled, 0);
  let dueSoFar = 0;
  let next: Schedule["next"] = null;

  const installments: Installment[] = raw.map((r, i) => {
    const paid = round2(Math.min(pool, r.amount));
    pool = round2(pool - paid);
    if (r.date <= today) dueSoFar += r.amount;
    const full = paid >= r.amount;
    const status: Installment["status"] = full
      ? "paid"
      : r.date < today
        ? "late"
        : paid > 0
          ? "partial"
          : r.date === today
            ? "due"
            : "upcoming";
    if (!full && !next) next = { date: r.date, amount: round2(r.amount - paid) };
    return { n: i + 1, date: r.date, amount: r.amount, paid, status };
  });

  dueSoFar = round2(dueSoFar);
  const diff = round2(settled - dueSoFar);
  return {
    installments,
    perMonth: instalmentAmount(principal, plan),
    lastDate: raw.length ? raw[raw.length - 1].date : null,
    dueSoFar,
    behind: diff < 0 ? -diff : 0,
    ahead: diff > 0 && raw.length ? Math.min(diff, round2(principal - dueSoFar)) : 0,
    next,
  };
}

/**
 * What still has to be paid up to `until` (inclusive), by date. Late amounts are moved to `today`,
 * because that's when the money is needed now. Used by the savings plan.
 */
export function amountsDueUntil(schedule: Schedule, today: string, until: string): { date: string; amount: number }[] {
  const out: { date: string; amount: number }[] = [];
  for (const i of schedule.installments) {
    if (i.date > until) break;
    const left = round2(i.amount - i.paid);
    if (left <= 0) continue;
    out.push({ date: i.date < today ? today : i.date, amount: left });
  }
  return out;
}

/** Validate plan fields from a form. Returns an error message, or the plan. */
export function parsePlan(input: {
  method: string;
  amount: number | null;
  percent: number | null;
  months: number | null;
  start: string | null;
}, principal: number): { error: string } | { plan: RepayPlan } {
  const method = (["flexible", "fixed", "percent", "installments"] as const).find((m) => m === input.method) ?? "flexible";
  if (method === "flexible") return { plan: { method, amount: null, percent: null, months: null, start: null } };
  if (!input.start) return { error: "Pick the date of the first payment." };
  if (method === "fixed") {
    if (!input.amount || input.amount <= 0) return { error: "Enter how much you pay each month." };
    if (input.amount > principal) return { error: "The monthly amount is more than the whole debt." };
    return { plan: { method, amount: input.amount, percent: null, months: null, start: input.start } };
  }
  if (method === "percent") {
    if (!input.percent || input.percent <= 0 || input.percent > 100) return { error: "Enter a percentage between 0.01 and 100." };
    return { plan: { method, amount: null, percent: input.percent, months: null, start: input.start } };
  }
  if (!input.months || !Number.isInteger(input.months) || input.months < 1 || input.months > 600)
    return { error: "Enter a number of months between 1 and 600." };
  return { plan: { method, amount: null, percent: null, months: input.months, start: input.start } };
}
