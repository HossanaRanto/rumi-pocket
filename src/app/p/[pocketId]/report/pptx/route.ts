import type { NextRequest } from "next/server";
import { getMonthlyReport } from "@/lib/report";
import { fileResponse, reportFileName, reportMonth } from "@/lib/reportFile";
import { renderReportPptx } from "@/lib/reportPptx";

export async function GET(req: NextRequest, ctx: RouteContext<"/p/[pocketId]/report/pptx">) {
  const { pocketId } = await ctx.params;
  const report = await getMonthlyReport(pocketId, reportMonth(req.url));
  const pptx = await renderReportPptx(report);
  return fileResponse(
    pptx,
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    reportFileName(report.pocketName, report.month, "pptx"),
  );
}
