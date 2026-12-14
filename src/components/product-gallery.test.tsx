import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { makeImages } from "@/test/fixtures";

import { ProductGallery } from "./product-gallery";

/**
 * The detail page's half of the image-less product fix (`cbf138f`).
 *
 * The gallery is one track of a two-column grid, so an empty `images` array used
 * to leave the buy column beside nothing. The branch at `product-gallery.tsx:19`
 * returns a single empty frame instead, which holds the column's shape the same
 * way a product card and a category tile do.
 */

describe("ProductGallery without images", () => {
  test("renders no image rather than throwing", () => {
    expect(() => render(<ProductGallery images={[]} />)).not.toThrow();
    expect(screen.queryByRole("img")).toBeNull();
  });

  test("keeps one placeholder frame so the column does not collapse", () => {
    const { container } = render(<ProductGallery images={[]} />);

    // The frame is a styled div, not an image: `aspect-product` is what gives
    // the empty column its height, so the assertion is on that class.
    expect(container.querySelectorAll(".aspect-product")).toHaveLength(1);
  });
});

describe("ProductGallery with images", () => {
  test("renders every frame in display order", () => {
    render(<ProductGallery images={makeImages(3)} />);

    const images = screen.getAllByRole("img");

    expect(images).toHaveLength(3);
    expect(images.map((image) => image.getAttribute("alt"))).toEqual([
      "Frame 1",
      "Frame 2",
      "Frame 3",
    ]);
  });

  test("gives the first frame loading priority as the page's LCP element", () => {
    render(<ProductGallery images={makeImages(2)} />);

    const [first, second] = screen.getAllByRole("img");

    expect(first.getAttribute("fetchpriority")).toBe("high");
    expect(second.getAttribute("fetchpriority")).toBeNull();
  });
});
