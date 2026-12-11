"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string } | undefined;

function safeNext(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return {
      error: error.code === "invalid_credentials" ? "That email and password don't match an account." : error.message,
    };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!fullName || !email) return { error: "Enter your name and email." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: `${await siteUrl()}/auth/callback?next=/` },
  });
  if (error) return { error: error.message };
  if (!data.session) {
    return { message: `We sent a confirmation link to ${email}. Open it to activate your account.` };
  }
  redirect("/");
}

export async function requestPasswordReset(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Enter the email you signed up with." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
  });
  if (error) return { error: error.message };
  // Same answer whether or not the account exists.
  return { message: `If ${email} has an account, a reset link is on its way. It expires in one hour.` };
}

export async function updatePassword(_: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  if (formData.get("stay") === "1") return { message: "Password changed." };
  redirect("/");
}

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  if (!fullName) return { error: "Enter your name." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return { error: "You're signed out. Sign in again." };
  const { error } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", uid);
  if (error) return { error: error.message };
  await supabase.auth.updateUser({ data: { full_name: fullName } });
  return { message: "Name saved." };
}

const AVATAR_TYPES: Record<string, string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" };
const AVATAR_MAX_BYTES = 1024 * 1024;

/** Store a profile picture in Supabase Storage (avatars/<user id>/<random>.<ext>) and keep only the newest. */
export async function uploadAvatar(formData: FormData): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a picture first." };
  const ext = AVATAR_TYPES[file.type];
  if (!ext) return { ok: false, error: "Use a JPG, PNG or WebP picture." };
  if (file.size > AVATAR_MAX_BYTES) return { ok: false, error: "That picture is over 1 MB. Try a smaller one." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return { ok: false, error: "You're signed out. Sign in again." };

  const { data: profile } = await supabase.from("profiles").select("avatar_path").eq("id", uid).single();
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (upErr) return { ok: false, error: upErr.message };

  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", uid);
  if (error) {
    await supabase.storage.from("avatars").remove([path]);
    return { ok: false, error: error.message };
  }
  if (profile?.avatar_path) await supabase.storage.from("avatars").remove([profile.avatar_path]);
  revalidatePath("/", "layout");
  return { ok: true, url: supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl };
}

export async function removeAvatar(): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return { ok: false, error: "You're signed out. Sign in again." };
  const { data: profile } = await supabase.from("profiles").select("avatar_path").eq("id", uid).single();
  const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", uid);
  if (error) return { ok: false, error: error.message };
  if (profile?.avatar_path) await supabase.storage.from("avatars").remove([profile.avatar_path]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
