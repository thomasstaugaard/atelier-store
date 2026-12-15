"use server";

import { inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { products, productImages } from "@/db/schema";

export async function favoriteProducts(input: string[]) {
  const ids = z.array(z.uuid()).max(100).parse(input);
  if (!ids.length) return [];
  const rows = await db.query.products.findMany({
    where: inArray(products.id, ids),
    with: { category: true, images: { orderBy: [productImages.position], limit: 1 } },
  });
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
