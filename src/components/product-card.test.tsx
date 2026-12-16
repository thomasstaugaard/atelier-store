import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { makeImage, makeProduct } from "@/test/fixtures";

import { ProductCard } from "./product-card";

/**
 * Regression cover for the image-less product fixed in `cbf138f`.
 *
 * `product_images` carries a foreign key to `products`, not the reverse, so a
 * product row with an empty gallery is legal and no constraint can forbid it.
 * Reading `product.images[0].url` on such a row threw, and because every product
 * page is prerendered, that one row failed the entire `next build` rather than
 * breaking its own cell. The guard is `const [cover] = product.images`
 * (`product-card.tsx:38`); this is what keeps it there.
 *
 * `next/image` renders under jsdom without a mock — verified before these tests
 * were written — so what is asserted is the real component, not a stand-in.
 */

describe("ProductCard without images", () => {
  test("renders no image rather than throwing", () => {
    const product = makeProduct({ images: [] });

    expect(() => render(<ProductCard product={product} />)).not.toThrow();
    expect(screen.queryByRole("img")).toBeNull();
  });

  test("still renders the name, price and link to the product", () => {
    render(<ProductCard product={makeProduct({ images: [] })} />);

    expect(
      screen.getByRole("heading", { name: "Fringed Knit Poncho" }),
    ).toBeDefined();
    expect(screen.getByText("$890")).toBeDefined();
    expect(
      screen
        .getByRole("link")
        .getAttribute("href"),
    ).toBe("/products/fringed-knit-poncho");
  });
});

describe("ProductCard with images", () => {
  test("renders the first frame with its own alt text", () => {
    const product = makeProduct({
      images: [
        makeImage({ id: "image-1", position: 0, alt: "The cover frame" }),
        makeImage({ id: "image-2", position: 1, alt: "A second frame" }),
      ],
    });

    render(<ProductCard product={product} />);

    // One cell shows one frame, even when the gallery holds more.
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img", { name: "The cover frame" })).toBeDefined();
  });

  test("marks a sold-out product and suppresses its badge", () => {
    const product = makeProduct({ stock: 0, badge: "New" });

    render(<ProductCard product={product} />);

    // Availability wins the corner: "New" on something unbuyable reads as a bug.
    expect(screen.getByText("Sold out")).toBeDefined();
    expect(screen.queryByText("New")).toBeNull();
  });
});
