import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { avatarUrl } from "@/lib/avatar";
import { createClient } from "@/lib/supabase/server";
import type { Rates } from "@/lib/money";
import type { Category, Platform, PocketSummary, Role } from "@/lib/types";

export const getSupabase = cache(createClient);

export const getCurrentUser = cache(async () => {
  const supabase = await getSupabase();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims.sub;
  if (!uid) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("id, email, full_name, avatar_path").eq("id", uid).single();
  return {
    id: uid,
    email: profile?.email ?? String(data.claims.email ?? ""),
    fullName: profile?.full_name || String(data.claims.email ?? "").split("@")[0],
    avatarUrl: avatarUrl(profile?.avatar_path),
  };
});

export const getMyPockets = cache(async (): Promise<PocketSummary[]> => {
  const user = await getCurrentUser();
  const supabase = await getSupabase();
  const { data } = await supabase
    .from("pocket_members")
    .select("role, pockets (id, name, base_currency)")
    .eq("user_id", user.id)
    .order("created_at");
  return (data ?? [])
    .filter((m) => m.pockets)
    .map((m) => ({ id: m.pockets!.id, name: m.pockets!.name, baseCurrency: m.pockets!.base_currency, role: m.role as Role }));
});

/** Everything most pocket pages need. Throws 404 if you are not a member. */
export const getPocket = cache(async (pocketId: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(pocketId)) notFound();
  const supabase = await getSupabase();
  const pockets = await getMyPockets();
  const me = pockets.find((p) => p.id === pocketId);
  if (!me) notFound();

  const [platformsRes, balancesRes, ratesRes, categoriesRes] = await Promise.all([
    supabase.from("platforms").select("*").eq("pocket_id", pocketId).order("sort_order").order("created_at"),
    supabase.from("platform_balances").select("platform_id, balance").eq("pocket_id", pocketId),
    supabase.from("exchange_rates").select("currency, rate_to_base").eq("pocket_id", pocketId),
    supabase.from("categories").select("*").eq("pocket_id", pocketId).order("name"),
  ]);

  const balances = new Map((balancesRes.data ?? []).map((b) => [b.platform_id!, Number(b.balance ?? 0)]));
  const platforms: Platform[] = (platformsRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    currency: p.currency,
    openingBalance: Number(p.opening_balance),
    weeklyLimit: p.weekly_limit == null ? null : Number(p.weekly_limit),
    color: p.color,
    archived: p.archived,
    purpose: p.purpose,
    balance: balances.get(p.id) ?? Number(p.opening_balance),
  }));

  const rates: Rates = {};
  for (const r of ratesRes.data ?? []) rates[r.currency] = Number(r.rate_to_base);

  const categories: Category[] = (categoriesRes.data ?? []).map((c) => ({
    id: c.id,
    parentId: c.parent_id,
    name: c.name,
    kind: c.kind,
    color: c.color,
  }));

  return {
    id: me.id,
    name: me.name,
    baseCurrency: me.baseCurrency,
    role: me.role,
    canEdit: me.role !== "viewer",
    platforms,
    rates,
    categories,
  };
});

export type PocketContext = Awaited<ReturnType<typeof getPocket>>;
