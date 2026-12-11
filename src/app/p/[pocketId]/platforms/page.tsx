import type { Metadata } from "next";
import { getPocket } from "@/lib/data";
import { PlatformsView } from "./PlatformsView";

export const metadata: Metadata = { title: "Platforms" };

export default async function PlatformsPage({ params }: PageProps<"/p/[pocketId]/platforms">) {
  const { pocketId } = await params;
  const pocket = await getPocket(pocketId);
  return <PlatformsView pocket={pocket} />;
}
