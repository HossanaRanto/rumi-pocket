import { SUPABASE_URL } from "@/lib/supabase/env";

/** Public URL of a profile picture stored at avatars/<path> in Supabase Storage. */
export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/avatars/${path.split("/").map(encodeURIComponent).join("/")}`;
}
