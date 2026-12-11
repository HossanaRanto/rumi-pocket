import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPocket, getSupabase } from "@/lib/data";
import { getBudgetItems } from "@/lib/budgets";
import { BudgetDetailView } from "./BudgetDetailView";

export const metadata: Metadata = { title: "Budget" };

export default async function BudgetPage({ params }: PageProps<"/p/[pocketId]/budgets/[budgetId]">) {
  const { pocketId, budgetId } = await params;
  const pocket = await getPocket(pocketId);
  const supabase = await getSupabase();
  const { data: budget } = await supabase.from("budgets").select("id, platform_id, month, note").eq("id", budgetId).eq("pocket_id", pocketId).maybeSingle();
  if (!budget) notFound();
  const { items, payments } = await getBudgetItems([budget.id]);
  const list = items.get(budget.id) ?? [];
  const { data: debts } = list.length
    ? await supabase.from("debts").select("id, counterparty, direction, budget_item_id").in("budget_item_id", list.map((i) => i.id))
    : { data: [] };
  return (
    <BudgetDetailView
      pocket={pocket}
      budget={{ id: budget.id, platformId: budget.platform_id, month: budget.month, note: budget.note }}
      items={list}
      payments={payments}
      debts={(debts ?? []).map((d) => ({ id: d.id, counterparty: d.counterparty, direction: d.direction, itemId: d.budget_item_id! }))}
    />
  );
}
