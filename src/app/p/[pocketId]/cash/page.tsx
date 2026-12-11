import type { Metadata } from "next";
import { getPocket, getSupabase } from "@/lib/data";
import { addDays, todayISO, weekStart } from "@/lib/dates";
import { getTransactions } from "@/lib/queries";
import { CashView } from "./CashView";

export const metadata: Metadata = { title: "Cash this week" };

const WEEKS = 12;

export default async function CashPage({ params }: PageProps<"/p/[pocketId]/cash">) {
  const { pocketId } = await params;
  const pocket = await getPocket(pocketId);
  const today = todayISO();
  const thisWeek = weekStart(today);
  const from = addDays(thisWeek, -7 * (WEEKS - 1));
  const cash = pocket.platforms.filter((p) => p.kind === "cash" && !p.archived);

  const txs = cash.length ? (await getTransactions(pocketId, from, addDays(thisWeek, 6))).filter((t) => cash.some((c) => c.id === t.platformId)) : [];

  // Last time each cash platform was counted.
  const supabase = await getSupabase();
  const { data: counts } = cash.length
    ? await supabase
        .from("transactions")
        .select("platform_id, occurred_on")
        .eq("pocket_id", pocketId)
        .eq("kind", "adjustment")
        .in(
          "platform_id",
          cash.map((c) => c.id),
        )
        .order("occurred_on", { ascending: false })
    : { data: [] };
  const lastCount: Record<string, string> = {};
  for (const c of counts ?? []) if (c.platform_id && !lastCount[c.platform_id]) lastCount[c.platform_id] = c.occurred_on;

  return <CashView pocket={pocket} today={today} thisWeek={thisWeek} weeks={WEEKS} txs={txs} lastCount={lastCount} />;
}
