import { z } from "zod";

/**
 * The two image forms on the edit screen, beside `validation/admin.ts`.
 *
 * Neither carries a file: a `File` is checked in `src/lib/media.ts`, where the
 * size and the decoded format can be judged together. These schemas cover the
 * text travelling with it.
 *
 * Alt text is required, not optional. `product_images.alt` is `not null` and it
 * is what a screen reader reads out in place of the garment; an empty string
 * would satisfy the column and no one else.
 *
 * The two upload limits live here rather than in `src/lib/media.ts` because the
 * form states them in its hint and that form is a Client Component: importing
 * them from the storage module would pull sharp and `node:fs` into the browser
 * bundle. This file is zod and constants only.
 */

export const ALT_MAX_LENGTH = 200;

/** The declared type, checked before a byte is read. */
export const ACCEPTED_UPLOAD_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const uploadImageSchema = z.object({
  productId: z.uuid("That piece could not be found."),
  alt: z
    .string()
    .trim()
    .min(1, "Describe the garment for a screen reader.")
    .max(ALT_MAX_LENGTH, "Keep the description under 200 characters."),
});

export const coverImageSchema = z.object({
  productId: z.uuid("That piece could not be found."),
  imageId: z.uuid("Choose one of this piece's frames."),
});

export type UploadImageInput = z.infer<typeof uploadImageSchema>;
export type CoverImageInput = z.infer<typeof coverImageSchema>;
