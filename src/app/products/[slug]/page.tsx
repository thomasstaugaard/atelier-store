import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductCard } from "@/components/product-card";
import { ProductGallery } from "@/components/product-gallery";
import { services } from "@/data/catalog";
import {
  getProductBySlug,
  getProductSlugs,
  getRelatedProducts,
  type CatalogProduct,
} from "@/db/queries/catalog";
import { formatPrice, stockLabel, stockState } from "@/lib/product";

/**
 * Every product is known at build time, so every detail page prerenders.
 *
 * Under `cacheComponents` this list may not be empty, and `dynamicParams` is
 * gone: a slug that is not in it falls through to `notFound()` below rather
 * than being rendered on demand.
 */
export async function generateStaticParams() {
  const slugs = await getProductSlugs();

  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) return { title: "Product not found" };

  // An image-less product is legal in the schema, and this runs for every
  // product at build time — indexing `images[0]` here would fail the whole
  // build rather than degrade one card. Omitted entirely when there is no
  // frame: an `images` key with nothing usable in it is worse than no key,
  // because a scraper will render the empty card.
  const [cover] = product.images;

  return {
    title: product.name,
    description: product.description,
    openGraph: {
      title: product.name,
      description: product.description,
      ...(cover ? { images: [{ url: cover.url, alt: cover.alt }] } : {}),
    },
  };
}

/**
 * Blocking, not instant.
 *
 * Everything on this page depends on the slug, so the alternative — handing
 * `params` to a child inside `<Suspense>` — would mean the shell is sent
 * before the product is known. That costs the 404: once the response has
 * started streaming its status is already committed, so an unknown slug
 * returns 200 with not-found UI inside it, and crawlers treat junk product
 * URLs as real pages. A correct status matters more here than shaving the
 * navigation, especially as every real product page is prerendered anyway.
 *
 * This is the documented `block` fix for the `instant-shell-url-data`
 * insight. Revisit if the catalogue grows past what can be prerendered.
 */
export const instant = false;

export default async function ProductPage({
  params,
}: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) notFound();

  const related = await getRelatedProducts(product.id, product.categoryId);

  return (
    <>
      <div className="container-full">
        {/* -------------------------------------------------------------- *
         * Breadcrumb. The category link points at the same route the header
         * and the homepage rail use, so the three agree.
         * -------------------------------------------------------------- */}
        <nav aria-label="Breadcrumb" className="py-5">
          <ol className="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="link-quiet">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href={`/${product.category.slug}`} className="link-quiet">
                {product.category.name}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">
              {product.name}
            </li>
          </ol>
        </nav>

        {/* -------------------------------------------------------------- *
         * Gallery and buy column. The gallery scrolls; the buy column sticks
         * beside it from `lg` up, which is the point at which the two fit
         * side by side. Below that they stack, image first.
         * -------------------------------------------------------------- */}
        <div className="gap-grid grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
          <ProductGallery images={product.images} />
          <BuyColumn product={product} />
        </div>
      </div>

      {/* ---------------------------------------------------------------- *
       * Related products — the listing grid primitive again, unchanged, so
       * a card reads the same here as it does on the homepage.
       * ---------------------------------------------------------------- */}
      {related.length > 0 ? (
        <section
          className="container-full section-sm"
          aria-labelledby="related-heading"
        >
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">More to consider</p>
              <h2 id="related-heading" className="text-display-md mt-3">
                You may also like
              </h2>
            </div>
            <Link href={`/${product.category.slug}`} className="link text-caps">
              All {product.category.name.toLowerCase()}
            </Link>
          </header>

          <div className="grid-products mt-10">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

function BuyColumn({ product }: { product: CatalogProduct }) {
  const state = stockState(product);
  const soldOut = state === "sold-out";
  const onSale = product.compareAtPriceCents !== null;

  return (
    <div className="lg:sticky lg:top-40 lg:self-start lg:py-4">
      <p className="eyebrow">
        <Link href={`/${product.category.slug}`} className="link-quiet">
          {product.category.name}
        </Link>
      </p>

      <h1 className="text-display-md mt-3">{product.name}</h1>

      <p className="price mt-5 text-base">
        {onSale ? (
          <>
            <span className="price-sale">
              {formatPrice(product.priceCents)}
            </span>{" "}
            <span className="price-was">
              {formatPrice(product.compareAtPriceCents!)}
            </span>
            <span className="sr-only">, reduced from the original price</span>
          </>
        ) : (
          formatPrice(product.priceCents)
        )}
      </p>

      <StockLine product={product} />

      <p className="text-body-sm text-ink-muted mt-6 max-w-measure">
        {product.description}
      </p>

      {/* Colours are shown, not selectable: there is one photographed
          colourway per product, so a swatch that changed nothing would be a
          lie. This becomes a control when variants reach the schema. */}
      <div className="mt-7">
        <h2 className="text-caps">
          {product.colors.length > 1 ? "Colours" : "Colour"}
        </h2>
        <p className="text-body-sm text-ink-muted mt-2">
          {product.colors.join(", ")}
        </p>
      </div>

      {/* No cart exists yet, so this button deliberately does nothing beyond
          reflecting availability. Wire it to a server action once there is an
          order table to write to. */}
      <button
        type="button"
        disabled={soldOut}
        className="btn btn-primary btn-block btn-lg mt-8"
      >
        {soldOut ? "Sold out" : "Add to bag"}
      </button>

      {soldOut ? (
        <p className="text-body-sm text-ink-muted mt-3">
          This piece has sold through. A client advisor can tell you whether it
          is due back.
        </p>
      ) : null}

      <div className="border-line mt-10 border-t pt-6">
        <h2 className="text-caps">Details</h2>
        <ul className="text-body-sm text-ink-muted mt-3 space-y-2">
          {product.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      </div>

      {/* The same promises the homepage strip makes, repeated at the point of
          decision. Read from the one list, so they cannot drift apart. */}
      <ul className="border-line mt-6 border-t pt-6">
        {services.slice(0, 3).map((service) => (
          <li key={service.title} className="mt-3 first:mt-0">
            <h3 className="text-body-sm">{service.title}</h3>
            <p className="text-body-sm text-ink-subtle">{service.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Availability, as a coloured dot and a short line beside the price. */
function StockLine({ product }: { product: CatalogProduct }) {
  const state = stockState(product);

  const dot = {
    "in-stock": "bg-success",
    "low-stock": "bg-sale",
    "sold-out": "bg-danger",
  }[state];

  const text = {
    "in-stock": "text-ink-muted",
    "low-stock": "text-sale",
    "sold-out": "text-ink-muted",
  }[state];

  return (
    <p className={`text-body-sm mt-3 flex items-center gap-2 ${text}`}>
      <span aria-hidden className={`inline-block size-1.5 rounded-full ${dot}`} />
      {stockLabel(product)}
    </p>
  );
}
