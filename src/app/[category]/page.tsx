import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductCard } from "@/components/product-card";
import { getCategories, getProductsByCategory } from "@/db/queries/catalog";
import type { CategoryRow } from "@/db/schema";

/**
 * Category listing — where every category link in the storefront points: the
 * header nav, the homepage's mobile rail, and both the breadcrumb and the
 * "All <category>" link on a product page.
 *
 * The same grid primitive and the same card as the homepage and /new, so a
 * product reads identically everywhere it can appear. The one difference is
 * that the cards drop their category eyebrow: under a heading that already
 * names the category, repeating it on every cell is noise.
 *
 * This is a root-level dynamic segment, so it answers for any single-segment
 * path no static route claims — /about and /search reach it too. Static
 * routes win over dynamic ones, so /new and /products/* are untouched, and
 * anything that is not a category slug falls through to `notFound()`.
 */

/**
 * A soft cap, not a page size: there is no pagination yet, and a category
 * with a real catalogue behind it needs one before this list can be trusted
 * to be complete. Comfortably more than any one category holds today.
 */
const CATEGORY_PRODUCT_LIMIT = 48;

/**
 * Matched in memory against the whole list rather than fetched by slug: the
 * root layout already reads this exact cache entry on every page to render
 * the header nav, so the lookup costs nothing and adds no second cache entry.
 */
async function findCategory(slug: string): Promise<CategoryRow | undefined> {
  const categories = await getCategories();

  return categories.find((category) => category.slug === slug);
}

/**
 * Every category is known at build time, so every category page prerenders.
 *
 * As on the product page, `dynamicParams` is gone under `cacheComponents`: a
 * slug absent from this list is not rendered on demand, it falls through to
 * the `notFound()` below.
 */
export async function generateStaticParams() {
  const categories = await getCategories();

  return categories.map((category) => ({ category: category.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[category]">): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await findCategory(slug);

  if (!category) return { title: "Page not found" };

  return {
    title: category.name,
    description: `${category.name} from the Atalier atelier — the current collection, newest first.`,
  };
}

/**
 * Blocking, not instant — the trade the product page documents, and for a
 * sharper reason here: this route also answers for every unclaimed
 * single-segment URL. Streaming a shell before the slug is resolved would
 * commit a 200 status, so /cart, /about and every other link the storefront
 * does not serve yet would return not-found UI inside a success response.
 */
export const instant = false;

export default async function CategoryPage({
  params,
}: PageProps<"/[category]">) {
  const { category: slug } = await params;
  const category = await findCategory(slug);

  if (!category) notFound();

  const products = await getProductsByCategory(
    category.id,
    CATEGORY_PRODUCT_LIMIT,
  );

  return (
    <>
      <div className="container-full">
        {/* The product page's breadcrumb, one level shallower — this page is
            the middle crumb there, so the two have to agree. */}
        <nav aria-label="Breadcrumb" className="py-5">
          <ol className="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="link-quiet">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">
              {category.name}
            </li>
          </ol>
        </nav>
      </div>

      <section
        className="container-full pb-section-sm"
        aria-labelledby="category-heading"
      >
        <header className="border-line border-b pb-8">
          <p className="eyebrow">Shop</p>
          <h1 id="category-heading" className="text-display-lg mt-3">
            {category.name}
          </h1>
          {/* No per-category copy exists to show: `categories` carries a name,
              a slug and a position, nothing else. This line describes the
              ordering, which is true of every category, rather than inventing
              merchandising copy the schema cannot hold — so it is dropped
              when there is no order to describe. */}
          {products.length > 0 ? (
            <p className="text-body-sm text-ink-muted mt-4 max-w-measure">
              The current collection, newest first.
            </p>
          ) : null}
        </header>

        {products.length > 0 ? (
          <>
            <p className="text-body-sm text-ink-subtle mt-6">
              {products.length} {products.length === 1 ? "piece" : "pieces"}
            </p>

            <div className="grid-products mt-8">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  showCategory={false}
                />
              ))}
            </div>
          </>
        ) : (
          <p className="text-body-lg text-ink-muted mt-10 max-w-measure">
            Nothing in {category.name.toLowerCase()} at the moment. The next
            delivery is on its way — see{" "}
            <Link href="/new" className="link">
              what has just arrived
            </Link>{" "}
            in the meantime.
          </p>
        )}
      </section>
    </>
  );
}
