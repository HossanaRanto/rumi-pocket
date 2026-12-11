import type { Category } from "@/lib/types";

/** Top-level category id, so reports group sub-categories under their parent. */
export function rootCategoryId(categories: Category[], id: string | null) {
  if (!id) return null;
  const c = categories.find((x) => x.id === id);
  return c?.parentId ?? c?.id ?? null;
}
