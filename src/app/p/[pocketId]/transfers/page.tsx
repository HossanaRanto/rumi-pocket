import type { Metadata } from "next";
import { getPocket, getSupabase } from "@/lib/data";
import { TransfersView, type TransferRow } from "./TransfersView";

export const metadata: Metadata = { title: "Transfers" };

export default async function TransfersPage({ params }: PageProps<"/p/[pocketId]/transfers">) {
  const { pocketId } = await params;
  const pocket = await getPocket(pocketId);
  const supabase = await getSupabase();
  const { data } = await supabase
    .from("transfers")
    .select("id, from_platform_id, to_platform_id, from_amount, to_amount, fee, rate, occurred_on, note")
    .eq("pocket_id", pocketId)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  const rows: TransferRow[] = (data ?? []).map((t) => ({
    id: t.id,
    fromId: t.from_platform_id,
    toId: t.to_platform_id,
    fromAmount: Number(t.from_amount),
    toAmount: Number(t.to_amount),
    fee: Number(t.fee),
    rate: Number(t.rate),
    occurredOn: t.occurred_on,
    note: t.note,
  }));
  return <TransfersView pocket={pocket} transfers={rows} />;
}
