import type { Metadata } from "next";
import { isMonthParam } from "@/lib/dates";
import { defaultFixMonth, getClosingHistory, getMonthEnd } from "@/lib/monthEnd";
import { MonthEndView } from "./MonthEndView";

export const metadata: Metadata = { title: "Month-end fix" };

export default async function MonthEndPage({ params, searchParams }: PageProps<"/p/[pocketId]/month-end">) {
  const { pocketId } = await params;
  const sp = await searchParams;
  const month = isMonthParam(sp.month as string) ? `${sp.month}-01` : defaultFixMonth();
  const [data, history] = await Promise.all([getMonthEnd(pocketId, month), getClosingHistory(pocketId)]);
  return <MonthEndView {...data} history={history} />;
}
