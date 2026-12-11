import type { Metadata } from "next";
import { getPlannedOutflows } from "@/lib/budgets";
import { getPocket } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { PlatformsView } from "./PlatformsView";

export const metadata: Metadata = { title: "Platforms" };

export default async function PlatformsPage({ params }: PageProps<"/p/[pocketId]/platforms">) {
  const { pocketId } = await params;
  const [pocket, outflows] = await Promise.all([getPocket(pocketId), getPlannedOutflows(pocketId, todayISO().slice(0, 7) + "-01")]);
  // Still planned to leave each platform this month (unpaid budget lines + debt payments due).
  const planned = Object.fromEntries([...outflows.byPlatform].map(([id, v]) => [id, v.lines + v.debts]));
  return <PlatformsView pocket={pocket} planned={planned} />;
}
