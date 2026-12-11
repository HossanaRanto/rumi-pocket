import type { Metadata } from "next";
import { getMyPockets } from "@/lib/data";
import { PocketsView } from "./PocketsView";

export const metadata: Metadata = { title: "Pockets" };

export default async function PocketsPage({ searchParams }: PageProps<"/pockets">) {
  const [pockets, sp] = await Promise.all([getMyPockets(), searchParams]);
  return <PocketsView pockets={pockets} startOpen={sp.new === "1"} />;
}
