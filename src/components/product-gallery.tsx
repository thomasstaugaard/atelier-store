"use client";

import { useRef, useState } from "react";
import Image from "next/image";

import type { ProductImageRow } from "@/db/schema";

export function ProductGallery({ images }: { images: ProductImageRow[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);

  function show(index: number) {
    const row = track.current;
    if (row) row.scrollTo({ left: row.clientWidth * index });
  }

  return (
    <div className="relative min-w-0 w-full max-lg:mx-auto max-lg:max-w-[30rem]">
      <div
        ref={track}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto motion-safe:scroll-smooth lg:gap-grid lg:grid lg:overflow-visible"
        onScroll={event => {
          const row = event.currentTarget;
          if (row.clientWidth) setCurrent(Math.round(row.scrollLeft / row.clientWidth));
        }}
      >
        {!images.length && <div className="aspect-product w-full" />}
        {images.map((image, index) => (
          <div key={image.id} className="aspect-product relative w-full shrink-0 snap-start">
            <Image
              src={image.url}
              alt={image.alt}
              fill
              preload={index === 0}
              fetchPriority={index === 0 ? "high" : undefined}
              sizes="(min-width: 64rem) 58vw, (min-width: 32rem) 30rem, 100vw"
              className="object-cover"
            />
          </div>
        ))}
      </div>
      {images.length > 1 && (
        <div className="bg-paper/95 absolute right-2 bottom-2 flex items-center lg:hidden">
          <button type="button" className="size-11 cursor-pointer disabled:opacity-30"
            aria-label="Previous image" disabled={current === 0} onClick={() => show(current - 1)}>
            ←
          </button>
          <span aria-live="polite" className="text-body-sm tabular-nums">
            {current + 1} / {images.length}
          </span>
          <button type="button" className="size-11 cursor-pointer disabled:opacity-30"
            aria-label="Next image" disabled={current >= images.length - 1} onClick={() => show(current + 1)}>
            →
          </button>
        </div>
      )}
    </div>
  );
}
