import Image from "next/image";

import type { ProductImageRow } from "@/db/schema";

/**
 * Detail-page imagery: one column, frames stacked in the order given, at the
 * same 3:4 the listing grid uses. No carousel — on a storefront this size a
 * scroll costs the customer nothing and keeps every frame reachable without
 * JavaScript.
 *
 * `sizes` describes the column, not the viewport: the gallery takes a little
 * over half the width from `lg` up and the whole of it below.
 */
export function ProductGallery({ images }: { images: ProductImageRow[] }) {
  // An un-photographed product still has to fill its column: the detail page
  // is a two-track grid, and an empty gallery would leave the buy column
  // floating beside nothing. One empty frame holds the shape, the same way a
  // product card and a category tile do.
  if (images.length === 0) {
    return (
      <div className="gap-grid grid grid-cols-1">
        <div className="aspect-product relative" />
      </div>
    );
  }

  return (
    <div className="gap-grid grid grid-cols-1">
      {images.map((image, index) => (
        <div key={image.id} className="aspect-product relative">
          <Image
            src={image.url}
            alt={image.alt}
            fill
            // The first frame is this page's LCP element.
            preload={index === 0}
            fetchPriority={index === 0 ? "high" : undefined}
            sizes="(min-width: 64rem) 58vw, 100vw"
            className="object-cover"
          />
        </div>
      ))}
    </div>
  );
}
