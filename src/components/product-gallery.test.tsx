import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { makeImage, makeImages } from "@/test/fixtures";

import { ProductGallery } from "./product-gallery";

/**
 * The detail page's half of the image-less product fix (`cbf138f`).
 *
 * The gallery is one track of a two-column grid, so an empty `images` array used
 * to leave the buy column beside nothing. The empty gallery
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
  test("updates the frame counter and navigation at the last photo", () => {
    const { container } = render(<ProductGallery images={makeImages(2)} />);
    const track = container.querySelector(".snap-x")!;
    Object.defineProperty(track, "clientWidth", { value: 320 });
    const next = screen.getByRole<HTMLButtonElement>("button", { name: "Next image" });
    const previous = screen.getByRole<HTMLButtonElement>("button", { name: "Previous image" });
    expect(previous.disabled).toBe(true);
    fireEvent.scroll(track, { target: { scrollLeft: 320 } });
    expect(screen.getByText("2 / 2")).toBeDefined();
    expect(next.disabled).toBe(true);
    expect(previous.disabled).toBe(false);
  });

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

  test("serves an uploaded frame from its stored path", () => {
    // What an upload records: a local `/media/{uuid}.webp` rather than the
    // sample catalogue's remote URL. The storefront renders it through the
    // same optimizer, which is why no `remotePatterns` entry is involved.
    const url = "/media/0f8e6d2c-4b1a-4c3d-9e7f-1a2b3c4d5e6f.webp";

    render(<ProductGallery images={[makeImage({ url })]} />);

    const src = screen.getByRole("img").getAttribute("src") ?? "";

    // Either form counts: the optimizer encodes the path into its own URL,
    // while an unoptimized render emits it as written.
    expect(src.includes(url) || src.includes(encodeURIComponent(url))).toBe(
      true,
    );
  });

  test("gives the first frame loading priority as the page's LCP element", () => {
    render(<ProductGallery images={makeImages(2)} />);

    const [first, second] = screen.getAllByRole("img");

    expect(first.getAttribute("fetchpriority")).toBe("high");
    expect(second.getAttribute("fetchpriority")).toBeNull();
  });
});
