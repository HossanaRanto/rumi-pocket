import type { NextRequest } from "next/server";
import { getMonthlyReport } from "@/lib/report";
import { fileResponse, reportFileName, reportMonth } from "@/lib/reportFile";
import { renderReportPdf } from "@/lib/reportPdf";

export async function GET(req: NextRequest, ctx: RouteContext<"/p/[pocketId]/report/pdf">) {
  const { pocketId } = await ctx.params;
  const report = await getMonthlyReport(pocketId, reportMonth(req.url));
  const pdf = await renderReportPdf(report);
  return fileResponse(pdf, "application/pdf", reportFileName(report.pocketName, report.month, "pdf"));
}
