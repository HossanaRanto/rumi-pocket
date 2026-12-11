import type { Metadata } from "next";
import { getPocket, getSupabase } from "@/lib/data";
import { ExpectedView, type ExpectedRow } from "./ExpectedView";

export const metadata: Metadata = { title: "Expected payments" };

export default async function ExpectedPage({ params }: PageProps<"/p/[pocketId]/expected">) {
  const { pocketId } = await params;
  const pocket = await getPocket(pocketId);
  const supabase = await getSupabase();
  const { data } = await supabase
    .from("expected_payments")
    .select("id, platform_id, title, payer, amount, expected_on, category_id, status, note, transactions (amount, occurred_on)")
    .eq("pocket_id", pocketId)
    .order("expected_on", { ascending: true })
    .limit(500);
  const rows: ExpectedRow[] = (data ?? []).map((e) => ({
    id: e.id,
    platformId: e.platform_id,
    title: e.title,
    payer: e.payer,
    amount: Number(e.amount),
    expectedOn: e.expected_on,
    categoryId: e.category_id,
    status: e.status,
    note: e.note,
    received: e.transactions?.[0] ? { amount: Number(e.transactions[0].amount), on: e.transactions[0].occurred_on } : null,
  }));
  return <ExpectedView pocket={pocket} rows={rows} />;
}
