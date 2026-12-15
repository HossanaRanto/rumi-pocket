import "server-only";
import { linePlanned, stillToPayOnLines } from "@/lib/budgetMath";
import { getSupabase } from "@/lib/data";
import { getDebtDues } from "@/lib/debtDues";

export type BudgetItemRow = {
  id: string;
  parentId: string | null;
  name: string;
  categoryId: string | null;
  planned: number;
  plannedOn: string | null;
  actual: number; // own payments only
};

export type BudgetSummary = {
  id: string;
  platformId: string;
  month: string;
  note: string | null;
  planned: number;
  actual: number;
  left: number; // still to pay on its lines, line by line
  itemCount: number;
};

/** Planned / actual per budget. A line's own amount is its limit; sub-expenses are taken out of it. */
export function rollup(items: BudgetItemRow[]) {
  const subs = new Map<string, BudgetItemRow[]>();
  for (const i of items) if (i.parentId) subs.set(i.parentId, [...(subs.get(i.parentId) ?? []), i]);
  let planned = 0;
  let actual = 0;
  const parents = items.filter((i) => !i.parentId);
  const tree = parents.map((p) => {
    const children = subs.get(p.id) ?? [];
    const pPlanned = linePlanned(p.planned, children);
    const pActual = p.actual + children.reduce((a, c) => a + c.actual, 0);
    planned += pPlanned;
    actual += pActual;
    return { ...p, planned: pPlanned, actual: pActual, ownPlanned: p.planned, ownActual: p.actual, children };
  });
  return { planned, actual, tree };
}

export async function getBudgetItems(budgetIds: string[]) {
  if (!budgetIds.length) return { items: new Map<string, BudgetItemRow[]>(), payments: [] as Payment[] };
  const supabase = await getSupabase();
  const { data: items } = await supabase
    .from("budget_items")
    .select("id, budget_id, parent_id, name, category_id, planned_amount, planned_on")
    .in("budget_id", budgetIds)
    .order("sort_order")
    .order("created_at");
  const ids = (items ?? []).map((i) => i.id);
  const { data: txs } = ids.length
    ? await supabase
        .from("transactions")
        .select("id, budget_item_id, platform_id, amount, occurred_on, description, debt_id")
        .in("budget_item_id", ids)
        .eq("kind", "expense")
        .order("occurred_on")
    : { data: [] };
  const actualById = new Map<string, number>();
  for (const t of txs ?? []) actualById.set(t.budget_item_id!, (actualById.get(t.budget_item_id!) ?? 0) - Number(t.amount));

  const byBudget = new Map<string, BudgetItemRow[]>();
  for (const i of items ?? []) {
    const row: BudgetItemRow = {
      id: i.id,
      parentId: i.parent_id,
      name: i.name,
      categoryId: i.category_id,
      planned: Number(i.planned_amount),
      plannedOn: i.planned_on,
      actual: actualById.get(i.id) ?? 0,
    };
    byBudget.set(i.budget_id, [...(byBudget.get(i.budget_id) ?? []), row]);
  }
  const payments: Payment[] = (txs ?? []).map((t) => ({
    id: t.id,
    itemId: t.budget_item_id!,
    platformId: t.platform_id,
    amount: -Number(t.amount),
    occurredOn: t.occurred_on,
    description: t.description,
    debtId: t.debt_id,
  }));
  return { items: byBudget, payments };
}

export type Payment = {
  id: string;
  itemId: string;
  platformId: string | null;
  amount: number;
  occurredOn: string;
  description: string | null;
  debtId: string | null;
};

export async function getBudgetsForMonth(pocketId: string, month: string): Promise<BudgetSummary[]> {
  const supabase = await getSupabase();
  const { data } = await supabase.from("budgets").select("id, platform_id, month, note").eq("pocket_id", pocketId).eq("month", month);
  const budgets = data ?? [];
  const { items } = await getBudgetItems(budgets.map((b) => b.id));
  return budgets.map((b) => {
    const list = items.get(b.id) ?? [];
    const r = rollup(list);
    return {
      id: b.id,
      platformId: b.platform_id,
      month: b.month,
      note: b.note,
      planned: r.planned,
      actual: r.actual,
      left: stillToPayOnLines(list),
      itemCount: r.tree.length,
    };
  });
}

/**
 * Money still planned to leave each platform this month: unpaid budget lines plus debt payments due.
 * The "balance after planned payments" is the balance minus this, until those payments are made.
 */
export async function getPlannedOutflows(pocketId: string, month: string) {
  const [budgets, dues] = await Promise.all([getBudgetsForMonth(pocketId, month), getDebtDues(pocketId, month)]);
  const byPlatform = new Map<string, { lines: number; debts: number }>();
  const add = (id: string, k: "lines" | "debts", v: number) => {
    const cur = byPlatform.get(id) ?? { lines: 0, debts: 0 };
    cur[k] += v;
    byPlatform.set(id, cur);
  };
  for (const b of budgets) add(b.platformId, "lines", b.left);
  for (const d of dues) if (d.platformId) add(d.platformId, "debts", Math.max(d.amount - d.paid, 0));
  return { byPlatform, dues, budgets };
}
