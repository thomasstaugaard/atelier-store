import { FavoriteButton } from "@/components/favorite-button";
import Image from "next/image";
import Link from "next/link";

import type { CatalogProduct } from "@/db/queries/catalog";
import { formatPrice, stockState } from "@/lib/product";

/**
 * Product cell. No border, no shadow, no card: the image is the card, which is
 * why the grid gap is tight and the metadata sits quietly underneath it.
 *
 * `sizes` mirrors the `grid-products` breakpoints (2 up → 3 at md → 4 at lg)
 * so the browser never downloads a larger file than the cell can display.
 */
export function ProductCard({
  product,
  sizes = "(min-width: 64rem) 25vw, (min-width: 48rem) 33vw, 50vw",
  showCategory = true,
}: {
  product: CatalogProduct;
  sizes?: string;
  /**
   * Off on a category page, where the heading already names the category and
   * repeating it on every cell is noise. On by default: elsewhere the grid
   * mixes categories, and the label is the only thing placing a piece.
   */
  showCategory?: boolean;
}) {
  const onSale = product.compareAtPriceCents !== null;
  const soldOut = stockState(product) === "sold-out";
  // Availability wins the corner: a "New" flag on something you cannot buy
  // reads as a mistake.
  const badge = soldOut ? "Sold out" : product.badge;
  // Nothing requires a product to have been photographed: `product_images`
  // points at `products`, not the other way round, so a row with an empty
  // gallery is legal. Destructured rather than indexed, because every product
  // page is prerendered — one image-less row read as `images[0].url` fails the
  // whole build, not just its own cell.
  const [cover] = product.images;

  return (
    <article className="relative min-w-0">
      <Link href={`/products/${product.slug}`} className="group block no-underline">
        <div className="aspect-product hover-zoom relative">
          {/* No cover keeps the frame rather than collapsing it: the inset
              surface `aspect-product` already paints reads as a quiet
              placeholder, which is how the category tiles treat the same gap. */}
          {cover ? (
            <Image
              src={cover.url}
              alt={cover.alt}
              fill
              sizes={sizes}
              className={`object-cover${soldOut ? " opacity-60" : ""}`}
            />
          ) : null}
          {badge ? (
            <span className="bg-paper text-eyebrow absolute top-3 left-3 px-2.5 py-1.5 uppercase">
              {badge}
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex flex-col gap-1">
          {showCategory ? (
            <p className="eyebrow">{product.category.name}</p>
          ) : null}
          <h3 className="text-body-sm font-sans group-hover:text-ink-muted transition-colors">
            {product.name}
          </h3>

          <p className="price mt-0.5">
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

          {product.colors.length > 1 ? (
            <p className="text-ink-subtle text-body-sm">
              {product.colors.length} colours
            </p>
          ) : null}
        </div>
      </Link>
      <FavoriteButton id={product.id} name={product.name} compact />
    </article>
  );
}
