import type { Metadata } from "next";
import { getPocket } from "@/lib/data";
import { isMonthParam, monthEnd, todayISO } from "@/lib/dates";
import { getBudgetItemOptions, getTransactions } from "@/lib/queries";
import { TransactionsView } from "./TransactionsView";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage({ params, searchParams }: PageProps<"/p/[pocketId]/transactions">) {
  const { pocketId } = await params;
  const sp = await searchParams;
  const month = isMonthParam(sp.month as string) ? `${sp.month}-01` : todayISO().slice(0, 7) + "-01";
  const platformId = typeof sp.platform === "string" ? sp.platform : undefined;
  const pocket = await getPocket(pocketId);
  const [txs, budgetItems] = await Promise.all([
    getTransactions(pocketId, month, monthEnd(month), { platformId }),
    getBudgetItemOptions(pocketId, month),
  ]);
  return <TransactionsView pocket={pocket} month={month} platformId={platformId ?? ""} txs={txs} budgetItems={budgetItems} />;
}
