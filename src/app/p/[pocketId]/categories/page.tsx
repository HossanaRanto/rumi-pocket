import type { Metadata } from "next";
import { getPocket } from "@/lib/data";
import { CategoriesView } from "./CategoriesView";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ params }: PageProps<"/p/[pocketId]/categories">) {
  const { pocketId } = await params;
  return <CategoriesView pocket={await getPocket(pocketId)} />;
}
