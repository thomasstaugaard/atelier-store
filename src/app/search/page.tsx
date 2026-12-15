import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ProductCard } from "@/components/product-card";
import { SearchFilters } from "@/components/search-filters";
import { getCategories } from "@/db/queries/catalog";
import { searchProducts } from "@/db/queries/search";
import { SEARCH_RESULT_LIMIT } from "@/lib/search";
import { parseSearch } from "@/lib/validation/search";

/**
 * Search — the destination of the header's Search link, which until now fell
 * through to `/[category]` and a 404.
 *
 * The shell prerenders and the results stream: `searchParams` is a request-time
 * API, so everything reading it sits inside a `<Suspense>` boundary, which is
 * what `cacheComponents` requires. The form streams with the results so it can
 * be rendered with the current query rather than hydrated into it.
 *
 * Same grid and same card as the homepage, /new and a category page.
 */

export const metadata: Metadata = {
  title: "Search",
  description:
    "Search the Atalier collection by name, category, price and availability.",
  // A result page is one of unbounded query permutations and is worth nothing
  // to an index; the pieces it links to are indexed on their own pages.
  robots: { index: false, follow: true },
};

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <div className="container-full">
      <nav aria-label="Breadcrumb" className="py-5">
        <ol className="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="link-quiet">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-ink">
            Search
          </li>
        </ol>
      </nav>

      <header className="pb-2">
        <p className="eyebrow">The collection</p>
        <h1 className="text-display-md mt-3">Search</h1>
      </header>

      <div className="pb-section-sm">
        <Suspense fallback={<SearchFallback />}>
          <SearchResults searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

function SearchFallback() {
  return (
    <p className="text-body-sm text-ink-muted mt-8" aria-busy>
      Reading the catalogue…
    </p>
  );
}

async function SearchResults({
  searchParams,
}: Pick<PageProps<"/search">, "searchParams">) {
  const [params, categories] = await Promise.all([
    searchParams,
    getCategories(),
  ]);
  const { filters, values, errors, active } = parseSearch(params, categories);
  const results = await searchProducts(filters);

  return (
    <>
      <SearchFilters categories={categories} values={values} errors={errors} />

      {results.length > 0 ? (
        <>
          <p className="text-body-sm text-ink-subtle mt-6">
            {results.length} {results.length === 1 ? "piece" : "pieces"}
            {active ? " matching" : " in the collection"}
            {/* Honest about the cap: there is no pagination yet, so a full
                page is "the first 48", not "all of them". */}
            {results.length === SEARCH_RESULT_LIMIT
              ? ` — showing the first ${SEARCH_RESULT_LIMIT}`
              : ""}
          </p>

          <div className="grid-products mt-8">
            {results.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </>
      ) : (
        <p className="text-body-lg text-ink-muted mt-10 max-w-measure">
          {active ? (
            <>
              Nothing matches that search. Try fewer filters, or browse{" "}
              <Link href="/categories" className="link">
                every category
              </Link>
              .
            </>
          ) : (
            <>
              The collection is empty at the moment. See{" "}
              <Link href="/new" className="link">
                what has just arrived
              </Link>{" "}
              in the meantime.
            </>
          )}
        </p>
      )}
    </>
  );
}
