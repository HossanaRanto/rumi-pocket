import type { Metadata } from "next";
import { isMonthParam, todayISO } from "@/lib/dates";
import { getMonthlyReport } from "@/lib/report";
import { ReportView } from "./ReportView";

export const metadata: Metadata = { title: "Monthly report" };

export default async function ReportPage({ params, searchParams }: PageProps<"/p/[pocketId]/report">) {
  const { pocketId } = await params;
  const sp = await searchParams;
  const month = isMonthParam(sp.month as string) ? `${sp.month}-01` : todayISO().slice(0, 8) + "01";
  const report = await getMonthlyReport(pocketId, month);
  return <ReportView pocketId={pocketId} report={report} />;
}
