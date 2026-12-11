import { AppShell } from "@/components/AppShell";
import { getCurrentUser, getMyPockets, getPocket } from "@/lib/data";

export default async function PocketLayout({ children, params }: LayoutProps<"/p/[pocketId]">) {
  const { pocketId } = await params;
  const [user, pockets, pocket] = await Promise.all([getCurrentUser(), getMyPockets(), getPocket(pocketId)]);
  return (
    <AppShell pocketId={pocket.id} pocketName={pocket.name} role={pocket.role} pockets={pockets} user={user}>
      {children}
    </AppShell>
  );
}
