import type { Metadata } from "next";
import { getPocket, getSupabase } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { getBudgetItemOptions } from "@/lib/queries";
import { DebtsView, type DebtRow } from "./DebtsView";

export const metadata: Metadata = { title: "Debts" };

export default async function DebtsPage({ params, searchParams }: PageProps<"/p/[pocketId]/debts">) {
  const { pocketId } = await params;
  const { pay } = await searchParams;
  const pocket = await getPocket(pocketId);
  const supabase = await getSupabase();
  const [{ data: debts }, { data: balances }, { data: movements }, budgetItems] = await Promise.all([
    supabase.from("debts").select("*").eq("pocket_id", pocketId).order("started_on", { ascending: false }),
    supabase.from("debt_balances").select("debt_id, settled, remaining").eq("pocket_id", pocketId),
    supabase
      .from("transactions")
      .select("id, debt_id, platform_id, kind, amount, debt_amount, occurred_on, description")
      .eq("pocket_id", pocketId)
      .not("debt_id", "is", null)
      .order("occurred_on")
      .order("created_at"),
    getBudgetItemOptions(pocketId, todayISO().slice(0, 7) + "-01"),
  ]);
  const bal = new Map((balances ?? []).map((b) => [b.debt_id!, { settled: Number(b.settled), remaining: Number(b.remaining) }]));

  // Name of the budget line each debt funds.
  const linkedIds = (debts ?? []).map((d) => d.budget_item_id).filter(Boolean) as string[];
  const { data: linked } = linkedIds.length
    ? await supabase.from("budget_items").select("id, name, budgets (month, platforms (name))").in("id", linkedIds)
    : { data: [] };
  const linkedName = new Map((linked ?? []).map((l) => [l.id, `${l.name} (${l.budgets?.platforms?.name ?? ""}, ${l.budgets?.month.slice(0, 7)})`]));

  const rows: DebtRow[] = (debts ?? []).map((d) => ({
    id: d.id,
    direction: d.direction,
    counterparty: d.counterparty,
    principal: Number(d.principal),
    currency: d.currency,
    startedOn: d.started_on,
    dueOn: d.due_on,
    note: d.note,
    closed: d.closed,
    budgetItemId: d.budget_item_id,
    budgetItemLabel: d.budget_item_id ? linkedName.get(d.budget_item_id) ?? null : null,
    repayPlatformId: d.repay_platform_id,
    plan: {
      method: d.repay_method,
      amount: d.repay_amount == null ? null : Number(d.repay_amount),
      percent: d.repay_percent == null ? null : Number(d.repay_percent),
      months: d.repay_months,
      start: d.repay_start,
    },
    settled: bal.get(d.id)?.settled ?? 0,
    remaining: bal.get(d.id)?.remaining ?? Number(d.principal),
    movements: (movements ?? [])
      .filter((m) => m.debt_id === d.id)
      .map((m) => ({
        id: m.id,
        platformId: m.platform_id,
        kind: m.kind,
        amount: Number(m.amount),
        debtAmount: m.debt_amount == null ? null : Number(m.debt_amount),
        occurredOn: m.occurred_on,
        description: m.description,
      })),
  }));
  return <DebtsView pocket={pocket} debts={rows} budgetItems={budgetItems} payId={typeof pay === "string" ? pay : null} />;
}
