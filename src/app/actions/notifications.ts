"use server";

import { getNotifications, type AppNotification } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export async function fetchNotifications(): Promise<AppNotification[]> {
  return getNotifications();
}

/** Remember these notifications as read for the signed-in user. */
export async function markNotificationsRead(keys: string[]): Promise<{ ok: boolean }> {
  const clean = [...new Set(keys.filter((k) => typeof k === "string" && k.length > 0 && k.length <= 200))].slice(0, 500);
  if (!clean.length) return { ok: true };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return { ok: false };
  const { error } = await supabase
    .from("notification_reads")
    .upsert(clean.map((key) => ({ user_id: uid, key })), { onConflict: "user_id,key", ignoreDuplicates: true });
  return { ok: !error };
}
