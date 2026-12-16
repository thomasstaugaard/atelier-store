import "server-only";

import { and, desc, eq, gt, gte, ilike, lte, or, type SQL } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import type { CatalogProduct } from "@/db/queries/catalog";
import { productImages, products } from "@/db/schema";
import { likeContains, SEARCH_RESULT_LIMIT } from "@/lib/search";
import type { SearchFilters } from "@/lib/validation/search";

/**
 * Read side of search.
 *
 * Deliberately **not** `use cache`, unlike `src/db/queries/catalog.ts`. The
 * in-stock filter is a stock read, and stock is read fresh everywhere it is a
 * promise to the customer; a shared cache keyed on an arbitrary search term
 * would also let a visitor fill it with entries nobody reads again. React's
 * `cache()` gives per-request dedupe only — keyed on the arguments, so it pays
 * off where two components are handed the same filters object. Every caller
 * must sit inside a `<Suspense>` boundary, since the filters come from
 * `searchParams`.
 *
 * Both patterns are parameters, not interpolated SQL, and the term is escaped
 * (`src/lib/search.ts`) so wildcards in it are matched literally.
 */
export const searchProducts = cache(
  async (
    filters: SearchFilters,
    limit = SEARCH_RESULT_LIMIT,
  ): Promise<CatalogProduct[]> => {
    const pattern = likeContains(filters.q);
    const nameMatch = ilike(products.name, pattern);
    const where: (SQL | undefined)[] = [
      filters.q === ""
        ? undefined
        : or(nameMatch, ilike(products.description, pattern)),
      filters.categoryId
        ? eq(products.categoryId, filters.categoryId)
        : undefined,
      filters.minPriceCents === null
        ? undefined
        : gte(products.priceCents, filters.minPriceCents),
      filters.maxPriceCents === null
        ? undefined
        : lte(products.priceCents, filters.maxPriceCents),
      filters.inStockOnly ? gt(products.stock, 0) : undefined,
    ];

    return db.query.products.findMany({
      where: and(...where),
      with: { category: true, images: { orderBy: [productImages.position] } },
      // A name match outranks a description match — false sorts before true in
      // Postgres, so descending floats it. Then the catalogue's own order, with
      // the same `slug` tie-break the other grids use.
      orderBy:
        filters.q === ""
          ? [desc(products.createdAt), products.slug]
          : [desc(nameMatch), desc(products.createdAt), products.slug],
      limit,
    });
  },
);
