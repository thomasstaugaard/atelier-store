// @vitest-environment node
import { expect, test } from "vitest";

import { coverImageSchema, uploadImageSchema } from "./media";

const ID = "0f8e6d2c-4b1a-4c3d-9e7f-1a2b3c4d5e6f";
const OTHER = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

test("an upload needs a product and alt text that says something", () => {
  expect(
    uploadImageSchema.parse({ productId: ID, alt: "  Chalk linen overshirt  " }),
  ).toEqual({ productId: ID, alt: "Chalk linen overshirt" });

  // `product_images.alt` is not null, and blank would satisfy the column
  // without describing anything to a screen reader.
  for (const alt of ["", "   ", "x".repeat(201)]) {
    expect(uploadImageSchema.safeParse({ productId: ID, alt }).success).toBe(
      false,
    );
  }

  expect(
    uploadImageSchema.safeParse({ productId: "nope", alt: "Overshirt" }).success,
  ).toBe(false);
});

test("a cover choice names both the piece and the frame", () => {
  expect(coverImageSchema.parse({ productId: ID, imageId: OTHER })).toEqual({
    productId: ID,
    imageId: OTHER,
  });

  expect(
    coverImageSchema.safeParse({ productId: ID, imageId: "" }).success,
  ).toBe(false);
  expect(
    coverImageSchema.safeParse({ productId: "", imageId: OTHER }).success,
  ).toBe(false);
});
