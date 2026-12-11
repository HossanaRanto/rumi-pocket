import "server-only";
import { getSupabase } from "@/lib/data";
import type { Tx } from "@/lib/types";

export async function getTransactions(pocketId: string, from: string, to: string, opts: { platformId?: string } = {}): Promise<Tx[]> {
  const supabase = await getSupabase();
  const rows: Tx[] = [];
  // Page through results: a year of activity can exceed the API's 1000-row default.
  for (let offset = 0; ; offset += 1000) {
    let q = supabase
      .from("transactions")
      .select("id, platform_id, kind, amount, occurred_on, description, category_id, budget_item_id, transfer_id, debt_id, debt_amount")
      .eq("pocket_id", pocketId)
      .gte("occurred_on", from)
      .lte("occurred_on", to)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + 999);
    if (opts.platformId) q = q.eq("platform_id", opts.platformId);
    const { data, error } = await q;
    if (error) throw error;
    for (const t of data ?? []) {
      rows.push({
        id: t.id,
        platformId: t.platform_id,
        kind: t.kind,
        amount: Number(t.amount),
        occurredOn: t.occurred_on,
        description: t.description,
        categoryId: t.category_id,
        budgetItemId: t.budget_item_id,
        transferId: t.transfer_id,
        debtId: t.debt_id,
        debtAmount: t.debt_amount == null ? null : Number(t.debt_amount),
      });
    }
    if (!data || data.length < 1000) break;
  }
  return rows;
}

export type BudgetItemOption = { id: string; label: string; currency: string; platformId: string };

/** Budget items of a month, for linking an expense to its plan. */
export async function getBudgetItemOptions(pocketId: string, month: string): Promise<BudgetItemOption[]> {
  const supabase = await getSupabase();
  const { data } = await supabase
    .from("budget_items")
    .select("id, name, parent_id, budgets!inner (month, platform_id, platforms (name, currency))")
    .eq("pocket_id", pocketId)
    .eq("budgets.month", month)
    .order("sort_order")
    .order("created_at");
  const items = data ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  return items.map((i) => {
    const parent = i.parent_id ? byId.get(i.parent_id) : null;
    return {
      id: i.id,
      label: `${parent ? parent.name + " › " : ""}${i.name} (${i.budgets.platforms?.name ?? ""})`,
      currency: i.budgets.platforms?.currency ?? "",
      platformId: i.budgets.platform_id,
    };
  });
}
