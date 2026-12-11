import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/data";
import { AccountView } from "./AccountView";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const user = await getCurrentUser();
  return <AccountView user={user} />;
}
