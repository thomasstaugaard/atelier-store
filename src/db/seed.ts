/**
 * Seeds the catalogue with the sample data the storefront shipped with.
 *
 *   npm run db:seed
 *
 * Idempotent: every write is an upsert keyed on `slug`, so running it twice
 * updates rather than duplicates, and a half-finished run can be repeated.
 *
 * It opens its own pool rather than reusing `src/db`, and closes it when the
 * script ends — a one-shot script should not inherit the app's long-lived
 * pool. The whole seed runs inside one transaction, so a failure part-way
 * through rolls back rather than leaving half a catalogue behind.
 *
 * Imports are relative: this runs under plain Node, outside Next, so the
 * `@/*` alias does not resolve — the same reason `src/db/index.ts` and
 * `src/lib/auth.ts` use relative paths.
 */
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { categories, productImages, products } from "./schema/store.ts";

/** Mirrors `photo()` in src/data/catalog.ts; duplicated to keep this standalone. */
function portrait(id: string): string {
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1400&h=1867&q=80`;
}

const categorySeed = [
  { slug: "ready-to-wear", name: "Ready-to-Wear", position: 0 },
  { slug: "outerwear", name: "Outerwear", position: 1 },
  { slug: "knitwear", name: "Knitwear", position: 2 },
  { slug: "bags", name: "Bags", position: 3 },
  { slug: "watches", name: "Watches", position: 4 },
  { slug: "accessories", name: "Accessories", position: 5 },
];

type ProductSeed = {
  slug: string;
  name: string;
  category: string;
  priceCents: number;
  compareAtPriceCents?: number;
  badge?: string;
  colors: string[];
  details: string[];
  stock: number;
  description: string;
  images: { url: string; alt: string }[];
};

const productSeed: ProductSeed[] = [
  {
    slug: "fringed-knit-poncho",
    name: "Fringed Knit Poncho",
    category: "knitwear",
    priceCents: 89000,
    badge: "New",
    colors: ["Ecru", "Camel"],
    details: [
      "70% wool, 30% alpaca",
      "Hand-framed in Scotland",
      "One size",
      "Dry clean only",
    ],
    stock: 6,
    description:
      "Knitted in one piece on a hand frame, with a deep fringe left unfinished at the hem. Falls from the shoulder without a seam to break the line, and sits equally well over a shirt or a slim knit.",
    images: [
      {
        url: portrait("1434389677669-e08b4cac3105"),
        alt: "Cream hand-knitted poncho with a fringed hem, on a wooden hanger.",
      },
    ],
  },
  {
    slug: "chevron-chain-shoulder-bag",
    name: "Chevron Chain Shoulder Bag",
    category: "bags",
    priceCents: 165000,
    badge: "New",
    colors: ["Blush", "Black"],
    details: [
      "Calfskin, palladium-finish hardware",
      "Made in Italy",
      "21 × 14 × 6 cm",
      "Detachable chain strap, 110 cm",
    ],
    stock: 2,
    description:
      "Panels of smooth calfskin set in a chevron and inlaid by hand, so the seams meet without a visible join. The chain drops to the hip or doubles for the shoulder.",
    images: [
      {
        url: portrait("1566150905458-1bf1fc113f0d"),
        alt: "Pale pink leather shoulder bag with a chevron inlay and silver chain strap.",
      },
    ],
  },
  {
    slug: "cotton-crewneck-t-shirt",
    name: "Cotton Crewneck T-Shirt",
    category: "ready-to-wear",
    priceCents: 18000,
    colors: ["White", "Black", "Navy"],
    details: [
      "100% long-staple cotton",
      "Woven and cut in Portugal",
      "Regular fit",
      "Machine wash cold, dry flat",
    ],
    stock: 48,
    description:
      "Long-staple cotton knitted to a close, dense jersey that holds its shape through the wash. The neck is bound rather than hemmed, which is what keeps it flat over time.",
    images: [
      {
        url: portrait("1521572163474-6864f9cf17ab"),
        alt: "Model wearing a plain white cotton crewneck t-shirt.",
      },
    ],
  },
  {
    slug: "technical-nylon-backpack",
    name: "Technical Nylon Backpack",
    category: "bags",
    priceCents: 120000,
    colors: ["Navy"],
    details: [
      "Technical nylon, leather trim",
      "Made in Italy",
      "42 × 30 × 14 cm",
      "Padded 15-inch laptop sleeve",
    ],
    stock: 11,
    description:
      "Cut from a tight technical nylon with a dry, matte hand, taped at every seam. The back panel is padded but flat, so the bag keeps its shape empty.",
    images: [
      {
        url: portrait("1553062407-98eeb64c6a62"),
        alt: "Navy technical nylon backpack standing against a pale wall.",
      },
    ],
  },
  {
    slug: "lace-trimmed-cardigan",
    name: "Lace-Trimmed Cardigan",
    category: "knitwear",
    priceCents: 135000,
    compareAtPriceCents: 175000,
    colors: ["Sage", "Rose"],
    details: [
      "85% merino wool, 15% silk",
      "Lace trim applied by hand",
      "Made in Italy",
      "Dry clean only",
    ],
    stock: 4,
    description:
      "A fine-gauge cardigan edged in a narrow cotton lace, applied by hand along the placket and cuffs. Cut short enough to wear closed as a top.",
    images: [
      {
        url: portrait("1509319117193-57bab727e09d"),
        alt: "Pastel knitted and lace garments hanging on a clothing rail.",
      },
    ],
  },
  {
    slug: "rose-gold-field-watch",
    name: "Rose Gold Field Watch",
    category: "watches",
    priceCents: 240000,
    colors: ["Taupe"],
    details: [
      "38 mm rose gold-plated steel case",
      "Swiss automatic movement",
      "Taupe calfskin strap",
      "5 ATM water resistant",
    ],
    stock: 0,
    description:
      "A field watch kept deliberately plain: a lacquered white dial, printed numerals and no date window. The rose gold case is brushed on the flanks and polished at the lugs.",
    images: [
      {
        url: portrait("1524592094714-0f0654e20314"),
        alt: "Rose gold wristwatch with a white dial and taupe leather strap, held in one hand.",
      },
    ],
  },
  {
    slug: "garment-dyed-cotton-tee",
    name: "Garment-Dyed Cotton Tee",
    category: "ready-to-wear",
    priceCents: 22000,
    colors: ["Sage", "Stone"],
    details: [
      "100% organic cotton",
      "Garment-dyed in Portugal",
      "Relaxed fit",
      "Machine wash cold with like colours",
    ],
    stock: 23,
    description:
      "Made up undyed and dyed as a finished garment, so the colour settles unevenly at the seams and softens with each wash rather than fading flat.",
    images: [
      {
        url: portrait("1523381210434-271e8be1f52b"),
        alt: "Sage green cotton t-shirts hanging on wooden hangers.",
      },
    ],
  },
  {
    slug: "tiered-organza-dress",
    name: "Tiered Organza Dress",
    category: "ready-to-wear",
    priceCents: 320000,
    badge: "Final pieces",
    colors: ["Blush"],
    details: [
      "100% silk organza, silk lining",
      "Made in Italy",
      "Midi length",
      "Dry clean only",
    ],
    stock: 1,
    description:
      "Four tiers of silk organza, each gathered onto the one above so the volume builds toward the hem. Lined to the knee; the sleeves are left unlined and hold their shape on their own.",
    images: [
      {
        url: portrait("1581044777550-4cfa60707c03"),
        alt: "Model in a pale pink tiered organza dress with voluminous sleeves in an open field.",
      },
    ],
  },
];

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.",
    );
  }

  // One clock for the whole run, so the staggered timestamps below are
  // evenly spaced regardless of how long the inserts take.
  const seedStartedAt = Date.now();
  const pool = new Pool({ connectionString });
  // `casing` must match src/db/index.ts and drizzle.config.ts, or this writes
  // "createdAt" where the migration created "created_at".
  const db = drizzle({ client: pool, casing: "snake_case" });

  try {
    await db.transaction(async (tx) => {
      // Categories first: products carry a non-null foreign key to them.
      const insertedCategories = await tx
        .insert(categories)
        .values(categorySeed)
        .onConflictDoUpdate({
          target: categories.slug,
          set: {
            name: sqlExcluded("name"),
            position: sqlExcluded("position"),
          },
        })
        .returning({ id: categories.id, slug: categories.slug });

      const categoryIdBySlug = new Map(
        insertedCategories.map((row) => [row.slug, row.id]),
      );

      for (const [index, seed] of productSeed.entries()) {
        const categoryId = categoryIdBySlug.get(seed.category);

        if (!categoryId) {
          throw new Error(
            `Product "${seed.slug}" references unknown category "${seed.category}".`,
          );
        }

        // Every row in one transaction would otherwise share a `created_at`:
        // Postgres `now()` is the transaction clock, not the statement clock.
        // That leaves "newest first" with nothing to sort by. Stagger them a
        // minute apart, first in the list being the newest.
        const createdAt = new Date(seedStartedAt - index * 60_000);

        const [product] = await tx
          .insert(products)
          .values({
            createdAt,
            slug: seed.slug,
            name: seed.name,
            categoryId,
            description: seed.description,
            priceCents: seed.priceCents,
            compareAtPriceCents: seed.compareAtPriceCents ?? null,
            badge: seed.badge ?? null,
            colors: seed.colors,
            details: seed.details,
            stock: seed.stock,
          })
          .onConflictDoUpdate({
            target: products.slug,
            set: {
              createdAt: sqlExcluded("created_at"),
              name: sqlExcluded("name"),
              categoryId: sqlExcluded("category_id"),
              description: sqlExcluded("description"),
              priceCents: sqlExcluded("price_cents"),
              compareAtPriceCents: sqlExcluded("compare_at_price_cents"),
              badge: sqlExcluded("badge"),
              colors: sqlExcluded("colors"),
              details: sqlExcluded("details"),
              stock: sqlExcluded("stock"),
            },
          })
          .returning({ id: products.id });

        // Replace the gallery wholesale: position is the identity here, and
        // re-seeding should not leave frames from a previous shape behind.
        await tx
          .delete(productImages)
          .where(eq(productImages.productId, product.id));

        // Guarded because Drizzle rejects an empty `values([])`: a seed entry
        // with no images would otherwise abort the transaction and roll back
        // the whole catalogue. The storefront renders a product without a
        // frame, so the seed should be able to write one.
        if (seed.images.length > 0) {
          await tx.insert(productImages).values(
            seed.images.map((image, position) => ({
              productId: product.id,
              url: image.url,
              alt: image.alt,
              position,
            })),
          );
        }
      }
    });

    console.log(
      `Seeded ${categorySeed.length} categories and ${productSeed.length} products.`,
    );
  } finally {
    await pool.end();
  }
}

/**
 * `excluded` is the row Postgres would have inserted had there been no
 * conflict — the standard way to say "overwrite with the incoming value".
 * Takes the SQL column name, not the TypeScript field name.
 */
function sqlExcluded(column: string) {
  return sql.raw(`excluded.${column}`);
}

main().catch((error: unknown) => {
  console.error("[seed] failed", error);
  process.exitCode = 1;
});
