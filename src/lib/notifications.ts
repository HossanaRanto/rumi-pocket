import "server-only";
import { getBudgetItems } from "@/lib/budgets";
import { linePlanned, stillToPayOnLines, unassignedLeft } from "@/lib/budgetMath";
import { getCurrentUser, getMyPockets, getPocket, getSupabase } from "@/lib/data";
import { addDays, addMonths, formatMonth, formatShortDate, monthStart, todayISO, weekStart } from "@/lib/dates";
import { buildSchedule, type RepayMethod } from "@/lib/debtSchedule";
import { formatAmount } from "@/lib/money";
import { getTransactions } from "@/lib/queries";
import { isSpending } from "@/lib/types";

export type NotificationTone = "info" | "warning" | "danger" | "success";

export type AppNotification = {
  /** Stable id: the same situation keeps the same key, so "read" sticks until something changes. */
  key: string;
  pocketId: string;
  pocketName: string;
  tone: NotificationTone;
  title: string;
  body: string;
  /** The day it's about, for sorting (most urgent first). */
  date: string;
  href: string;
  read: boolean;
};

/** How many days ahead "due soon" looks. */
export const SOON_DAYS = 3;

const when = (date: string, today: string) => {
  if (date === today) return "today";
  if (date === addDays(today, 1)) return "tomorrow";
  return `on ${formatShortDate(date)}`;
};
const daysLate = (date: string, today: string) =>
  Math.round((Date.parse(today + "T00:00:00Z") - Date.parse(date + "T00:00:00Z")) / 86_400_000);

/** Everything worth telling the signed-in user about, across all their pockets. */
export async function getNotifications(): Promise<AppNotification[]> {
  const [user, pockets] = await Promise.all([getCurrentUser(), getMyPockets()]);
  const supabase = await getSupabase();
  const today = todayISO();
  const soon = addDays(today, SOON_DAYS);

  const perPocket = await Promise.all(pockets.map((p) => pocketNotifications(p.id, today, soon)));
  const list = perPocket.flat();

  // Being added to someone else's pocket (last 30 days).
  const { data: memberships } = await supabase
    .from("pocket_members")
    .select("pocket_id, role, created_at")
    .eq("user_id", user.id)
    .neq("role", "owner")
    .gte("created_at", addDays(today, -30));
  for (const m of memberships ?? []) {
    const p = pockets.find((x) => x.id === m.pocket_id);
    if (!p) continue;
    list.push({
      key: `shared:${m.pocket_id}:${m.role}`,
      pocketId: p.id,
      pocketName: p.name,
      tone: "info",
      title: `You can now ${m.role === "editor" ? "edit" : "view"} ${p.name}`,
      body: m.role === "editor" ? "You were added as an editor: you can record and change things." : "You were added as a viewer: you can see everything, not change it.",
      date: m.created_at.slice(0, 10),
      href: `/p/${p.id}`,
      read: false,
    });
  }

  const keys = list.map((n) => n.key);
  const { data: reads } = keys.length ? await supabase.from("notification_reads").select("key").in("key", keys) : { data: [] };
  const readSet = new Set((reads ?? []).map((r) => r.key));
  const rank: Record<NotificationTone, number> = { danger: 0, warning: 1, info: 2, success: 3 };
  return list
    .map((n) => ({ ...n, read: readSet.has(n.key) }))
    .sort((a, b) => Number(a.read) - Number(b.read) || rank[a.tone] - rank[b.tone] || a.date.localeCompare(b.date));
}

async function pocketNotifications(pocketId: string, today: string, soon: string): Promise<AppNotification[]> {
  const supabase = await getSupabase();
  const pocket = await getPocket(pocketId);
  const out: AppNotification[] = [];
  const push = (n: Omit<AppNotification, "pocketId" | "pocketName" | "read">) => out.push({ ...n, pocketId, pocketName: pocket.name, read: false });
  const base = `/p/${pocketId}`;
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const month = monthStart(today);

  const [expectedRes, debtsRes, balRes, budgetsRes] = await Promise.all([
    supabase.from("expected_payments").select("id, title, payer, amount, expected_on, platform_id").eq("pocket_id", pocketId).eq("status", "pending").lte("expected_on", soon),
    supabase
      .from("debts")
      .select("id, direction, counterparty, currency, principal, due_on, repay_method, repay_amount, repay_percent, repay_months, repay_start")
      .eq("pocket_id", pocketId)
      .eq("closed", false),
    supabase.from("debt_balances").select("debt_id, settled, remaining").eq("pocket_id", pocketId),
    supabase.from("budgets").select("id, platform_id").eq("pocket_id", pocketId).eq("month", month),
  ]);

  // Money you're expecting to receive.
  for (const e of expectedRes.data ?? []) {
    const cur = byId.get(e.platform_id)?.currency ?? pocket.baseCurrency;
    const amount = formatAmount(Number(e.amount), cur);
    const from = e.payer ? ` from ${e.payer}` : "";
    if (e.expected_on < today) {
      push({
        key: `expected:${e.id}:late`,
        tone: "warning",
        title: `${e.title} hasn't arrived`,
        body: `${amount}${from} was expected ${daysLate(e.expected_on, today)} day(s) ago. Mark it received, or change the date.`,
        date: e.expected_on,
        href: `${base}/expected`,
      });
    } else {
      push({
        key: `expected:${e.id}:soon`,
        tone: "info",
        title: `${e.title} expected ${when(e.expected_on, today)}`,
        body: `${amount}${from}, on ${byId.get(e.platform_id)?.name ?? "a platform"}.`,
        date: e.expected_on,
        href: `${base}/expected`,
      });
    }
  }

  // Debts: payments you have to make, and money you should get back.
  const bal = new Map((balRes.data ?? []).map((b) => [b.debt_id!, { settled: Number(b.settled), remaining: Number(b.remaining) }]));
  for (const d of debtsRes.data ?? []) {
    const principal = Number(d.principal);
    const { settled, remaining } = bal.get(d.id) ?? { settled: 0, remaining: principal };
    if (remaining <= 0) continue;
    const borrowed = d.direction === "borrowed";
    const href = `${base}/debts${borrowed ? `?pay=${d.id}` : ""}`;
    let lateAmount = 0;
    let firstLate: string | null = null;
    let next: { date: string; amount: number } | null = null;

    if ((d.repay_method as RepayMethod) !== "flexible") {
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
        today,
      );
      for (const i of sch.installments) {
        if (i.status === "late") {
          lateAmount += i.amount - i.paid;
          firstLate ??= i.date;
        }
      }
      if (sch.next && sch.next.date >= today && sch.next.date <= soon) next = sch.next;
    } else if (d.due_on) {
      if (d.due_on < today) {
        lateAmount = remaining;
        firstLate = d.due_on;
      } else if (d.due_on <= soon) next = { date: d.due_on, amount: remaining };
    }

    if (firstLate && lateAmount > 0) {
      const amount = formatAmount(lateAmount, d.currency);
      push({
        key: `debt:${d.id}:late:${firstLate}`,
        tone: borrowed ? "danger" : "warning",
        title: borrowed ? `Payment to ${d.counterparty} is late` : `${d.counterparty} is late paying you back`,
        body: `${amount} was due ${formatShortDate(firstLate)}.`,
        date: firstLate,
        href,
      });
    }
    if (next) {
      const amount = formatAmount(next.amount, d.currency);
      push({
        key: `debt:${d.id}:due:${next.date}`,
        tone: borrowed ? "warning" : "info",
        title: borrowed ? `Pay ${d.counterparty} ${when(next.date, today)}` : `${d.counterparty} should pay you back ${when(next.date, today)}`,
        body: borrowed ? `${amount} is due.` : `${amount} is expected.`,
        date: next.date,
        href,
      });
    }
  }

  // This month's budgets: dated lines due soon or late, and budgets over plan.
  const budgets = budgetsRes.data ?? [];
  if (budgets.length) {
    const { items } = await getBudgetItems(budgets.map((b) => b.id));
    for (const b of budgets) {
      const p = byId.get(b.platform_id);
      const cur = p?.currency ?? pocket.baseCurrency;
      const lines = items.get(b.id) ?? [];
      const href = `${base}/budgets/${b.id}`;
      const kidsOf = (id: string) => lines.filter((c) => c.parentId === id);
      for (const l of lines) {
        if (!l.plannedOn || l.plannedOn > soon) continue;
        const kids = kidsOf(l.id);
        // Sub-expenses remind on their own; the line itself only for what they leave of its amount.
        const left = kids.length ? unassignedLeft(l, kids) : l.planned - l.actual;
        if (left <= 0) continue;
        const late = l.plannedOn < today;
        push({
          key: `line:${l.id}:${late ? "late" : "soon"}:${l.plannedOn}`,
          tone: late ? "warning" : "info",
          title: late ? `${l.name} isn't paid yet` : `${l.name} is due ${when(l.plannedOn, today)}`,
          body: `${formatAmount(left, cur)} left on your ${p?.name ?? ""} budget${late ? `, due ${formatShortDate(l.plannedOn)}` : ""}.`,
          date: l.plannedOn,
          href,
        });
      }
      const planned = lines.filter((l) => !l.parentId).reduce((a, l) => a + linePlanned(l.planned, kidsOf(l.id)), 0);
      const actual = lines.reduce((a, l) => a + l.actual, 0);
      if (planned > 0 && actual > planned) {
        push({
          key: `budget:${b.id}:over`,
          tone: "warning",
          title: `${p?.name ?? "A"} budget is over plan`,
          body: `${formatAmount(actual - planned, cur)} more than planned this month.`,
          date: today,
          href,
        });
      }
      // Not enough money on the platform for what's still planned.
      const stillDue = stillToPayOnLines(lines);
      if (p && stillDue > 0 && p.balance < stillDue) {
        push({
          key: `budget:${b.id}:short:${month}`,
          tone: "warning",
          title: `${p.name} may not cover this month's budget`,
          body: `${formatAmount(stillDue, cur)} still to pay, ${formatAmount(p.balance, cur)} on it now.`,
          date: today,
          href,
        });
      }
    }
  }

  // Weekly cash limits.
  const cash = pocket.platforms.filter((p) => !p.archived && p.kind === "cash" && p.weeklyLimit);
  if (cash.length) {
    const week = weekStart(today);
    const txs = await getTransactions(pocketId, week, today);
    for (const p of cash) {
      const spent = txs.filter((t) => t.platformId === p.id && isSpending(t)).reduce((a, t) => a - t.amount, 0);
      const limit = p.weeklyLimit!;
      const level = spent >= limit ? 100 : spent >= limit * 0.8 ? 80 : 0;
      if (!level) continue;
      push({
        key: `cash:${p.id}:${week}:${level}`,
        tone: level === 100 ? "danger" : "warning",
        title: level === 100 ? `${p.name}: weekly limit reached` : `${p.name}: 80% of the weekly limit used`,
        body: `${formatAmount(spent, p.currency)} spent of ${formatAmount(limit, p.currency)} this week.`,
        date: today,
        href: `${base}/cash`,
      });
    }
  }

  // Platforms below zero.
  for (const p of pocket.platforms) {
    if (p.archived || p.balance >= 0) continue;
    push({
      key: `negative:${p.id}:${month}`,
      tone: "danger",
      title: `${p.name} is below zero`,
      body: `It shows ${formatAmount(p.balance, p.currency)}. Record what's missing, or count the balance.`,
      date: today,
      href: `${base}/platforms`,
    });
  }

  // Currencies without an exchange rate: totals leave them out.
  const missing = [...new Set(pocket.platforms.filter((p) => !p.archived && p.currency !== pocket.baseCurrency && !pocket.rates[p.currency]).map((p) => p.currency))];
  for (const c of missing) {
    push({
      key: `rate:${pocketId}:${c}`,
      tone: "info",
      title: `Set a rate for ${c}`,
      body: `Totals in ${pocket.baseCurrency} leave out your ${c} platforms until you set its rate.`,
      date: today,
      href: `${base}/settings`,
    });
  }

  // Month-end fix: from the 26th for this month, and during the first week for last month.
  const day = Number(today.slice(8, 10));
  const fixMonth = day >= 26 ? month : day <= 7 ? addMonths(month, -1) : null;
  if (fixMonth && pocket.canEdit) {
    const { data: closed } = await supabase.from("month_closings").select("month").eq("pocket_id", pocketId).eq("month", fixMonth).maybeSingle();
    if (!closed) {
      const late = fixMonth !== month;
      push({
        key: `monthend:${pocketId}:${fixMonth}`,
        tone: late ? "warning" : "info",
        title: `Fix your balances for ${formatMonth(fixMonth)}`,
        body: "Enter what each platform really holds; anything you forgot to record is corrected in one go.",
        date: today,
        href: `${base}/month-end?month=${fixMonth.slice(0, 7)}`,
      });
    }
  }

  return out;
}
