import { z } from "zod";

import { MAX_LINE_QUANTITY } from "../cart";

/**
 * Server-side validation for the bag actions, beside `validation/auth.ts`.
 *
 * Server Actions are reachable outside the UI, so every field a control sends
 * is parsed here before anything touches the database. Note what is *not* in
 * these schemas: no cart id, no price and no total. Ownership is re-derived
 * from the session and the cookie on every write, and money is read from
 * `products` — neither is accepted from a caller.
 *
 * `productId` and `itemId` are UUIDs because the columns are; existence is
 * checked by the write itself, which is the only check that cannot race.
 */

const quantity = z
  .number()
  .int("Choose a whole number.")
  .min(1, "Choose at least one.")
  .max(MAX_LINE_QUANTITY, `Up to ${MAX_LINE_QUANTITY} per piece.`);

export const addToCartSchema = z.object({
  productId: z.uuid("That piece could not be found."),
  quantity,
});

export const setQuantitySchema = z.object({
  itemId: z.uuid("That line could not be found."),
  quantity,
});

export const removeItemSchema = z.object({
  itemId: z.uuid("That line could not be found."),
});

export type AddToCartInput = z.infer<typeof addToCartSchema>;
export type SetQuantityInput = z.infer<typeof setQuantitySchema>;
export type RemoveItemInput = z.infer<typeof removeItemSchema>;
