"use server";

import { requireAdmin } from "@/lib/admin";
import { searchAdmin, type SearchHit } from "@/lib/admin-search";

export async function adminSearch(q: string): Promise<SearchHit[]> {
  const { db } = await requireAdmin();
  return searchAdmin(db, String(q ?? ""));
}
