import type { Metadata } from "next";
import { getCurrentUser, getPocket, getSupabase } from "@/lib/data";
import { SettingsView, type Member } from "./SettingsView";
import { avatarUrl } from "@/lib/avatar";

export const metadata: Metadata = { title: "Pocket settings" };

export default async function SettingsPage({ params }: PageProps<"/p/[pocketId]/settings">) {
  const { pocketId } = await params;
  const [pocket, user] = await Promise.all([getPocket(pocketId), getCurrentUser()]);
  const supabase = await getSupabase();
  const { data: members } = await supabase.from("pocket_members").select("user_id, role, created_at").eq("pocket_id", pocketId).order("created_at");
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, email, full_name, avatar_path").in("id", ids) : { data: [] };
  const prof = new Map((profiles ?? []).map((p) => [p.id, p]));
  const list: Member[] = (members ?? []).map((m) => ({
    userId: m.user_id,
    role: m.role,
    email: prof.get(m.user_id)?.email ?? "",
    name: prof.get(m.user_id)?.full_name || prof.get(m.user_id)?.email || "Member",
    avatarUrl: avatarUrl(prof.get(m.user_id)?.avatar_path),
  }));
  return <SettingsView pocket={pocket} members={list} me={user.id} />;
}
