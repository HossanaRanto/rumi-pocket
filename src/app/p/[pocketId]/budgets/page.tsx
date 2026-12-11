import type { Metadata } from "next";
import { getPocket } from "@/lib/data";
import { addMonths, isMonthParam, todayISO } from "@/lib/dates";
import { getBudgetsForMonth } from "@/lib/budgets";
import { BudgetsView } from "./BudgetsView";

export const metadata: Metadata = { title: "Budgets" };

export default async function BudgetsPage({ params, searchParams }: PageProps<"/p/[pocketId]/budgets">) {
  const { pocketId } = await params;
  const sp = await searchParams;
  const month = isMonthParam(sp.month as string) ? `${sp.month}-01` : todayISO().slice(0, 7) + "-01";
  const [pocket, budgets, previous] = await Promise.all([
    getPocket(pocketId),
    getBudgetsForMonth(pocketId, month),
    getBudgetsForMonth(pocketId, addMonths(month, -1)),
  ]);
  return <BudgetsView pocket={pocket} month={month} budgets={budgets} previous={previous} />;
}
