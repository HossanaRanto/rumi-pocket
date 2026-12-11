import "server-only";
import { isMonthParam, todayISO } from "@/lib/dates";

/** ?month=YYYY-MM, or this month. */
export function reportMonth(url: string) {
  const m = new URL(url).searchParams.get("month") ?? undefined;
  return isMonthParam(m) ? `${m}-01` : todayISO().slice(0, 8) + "01";
}

/** A safe download name like rumi-pocket-personal-2026-12.pdf */
export function reportFileName(pocketName: string, month: string, ext: string) {
  const slug = pocketName
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .slice(0, 40);
  return `rumi-pocket-${slug || "pocket"}-${month.slice(0, 7)}.${ext}`;
}

export function fileResponse(body: Buffer, type: string, name: string) {
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
