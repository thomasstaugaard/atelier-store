import { z } from "zod";

/**
 * Server-side validation for the administrative product forms, beside
 * `validation/auth.ts` and `validation/cart.ts`.
 *
 * Two things are load-bearing here.
 *
 * **Money never passes through a float.** A price is typed as dollars and
 * cents and converted to integer cents by string arithmetic, so `129.95`
 * cannot arrive as `12994.999…`. Anything with more than two decimal places is
 * refused rather than rounded: rounding someone's price silently is worse than
 * asking them to retype it.
 *
 * **The bounds mirror the database.** `products_price_cents_positive`,
 * `products_stock_non_negative` and `products_compare_at_above_price` in
 * `src/db/schema/store.ts` are the backstop; these messages exist so a mistake
 * lands under the input instead of arriving as a thrown constraint violation.
 * Change a check there and change the matching rule here.
 */

/** A URL segment: lowercase, digits, single hyphens, no leading or trailing. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Just under the order ceiling in `src/db/orders.ts`, in cents. */
export const MAX_PRICE_CENTS = 99_999_999;

/** A storefront that is not a warehouse. Keeps a typo from becoming stock. */
export const MAX_STOCK = 100_000;

/** Entries in `colors` / `details`, which are rendered as plain lists. */
export const MAX_LIST_ENTRIES = 12;

/**
 * Dollars and cents to integer cents, or null when the input is not money.
 *
 * Accepts an optional `$` and thousands separators because both get pasted in;
 * separators are stripped wherever they sit rather than checked for grouping.
 * Returns null rather than throwing, so the caller decides the message.
 */
export function moneyToCents(input: string): number | null {
  const normalised = input.trim().replace(/^\$/, "").replaceAll(",", "");

  if (!/^\d{1,9}(\.\d{1,2})?$/.test(normalised)) return null;

  const [whole, fraction = ""] = normalised.split(".");

  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/**
 * A textarea of one entry per line to a string array.
 *
 * Blank lines are dropped rather than stored, so a trailing newline does not
 * become an empty swatch label on the product page.
 */
export function toList(input: string): string[] {
  return input
    .split("\n")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
}

const money = (message: string) =>
  z
    .string()
    .trim()
    .transform((value, ctx) => {
      const cents = moneyToCents(value);

      if (cents === null) {
        ctx.addIssue(message);

        return z.NEVER;
      }

      return cents;
    });

const list = z.string().transform(toList).pipe(
  z
    .array(z.string().max(80, "Keep each entry under 80 characters."))
    .max(MAX_LIST_ENTRIES, `Up to ${MAX_LIST_ENTRIES} entries.`),
);

/** An optional text field: an empty box means "no value", not an empty string. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? null : value));

const productFields = {
  name: z
    .string()
    .trim()
    .min(1, "Enter a name.")
    .max(120, "That name is too long."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter a slug.")
    .max(64, "That slug is too long.")
    .regex(SLUG_PATTERN, "Use lowercase letters, numbers and single hyphens."),
  categoryId: z.uuid("Choose a category."),
  description: z
    .string()
    .trim()
    .min(1, "Enter a description.")
    .max(2000, "That description is too long."),
  price: money("Enter a price like 129.95.").pipe(
    z
      .number()
      .min(1, "A price must be above zero.")
      .max(MAX_PRICE_CENTS, "That price is too high."),
  ),
  compareAtPrice: z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (value === "") return null;

      const cents = moneyToCents(value);

      if (cents === null || cents < 1 || cents > MAX_PRICE_CENTS) {
        ctx.addIssue("Enter a was-price like 180.00, or leave it empty.");

        return z.NEVER;
      }

      return cents;
    }),
  badge: optionalText(40, "That badge is too long."),
  colors: list,
  details: list,
  stock: z
    .string()
    .trim()
    .regex(/^\d+$/, "Enter a whole number of units.")
    .transform(Number)
    .pipe(z.number().int().max(MAX_STOCK, "That is more stock than allowed.")),
};

/**
 * `compareAtPriceCents > priceCents`, reported under the was-price. Mirrors
 * `products_compare_at_above_price`; a lower was-price would render as a
 * discount upward.
 */
const comparePriceAbovePrice = (values: {
  price: number;
  compareAtPrice: number | null;
}) => values.compareAtPrice === null || values.compareAtPrice > values.price;

const comparePriceIssue = {
  message: "A was-price must be above the price.",
  path: ["compareAtPrice"],
};

export const createProductSchema = z
  .object(productFields)
  .refine(comparePriceAbovePrice, comparePriceIssue);

/**
 * Editing carries two extra fields.
 *
 * `expectedStock` is what the form was rendered with. The update refuses to
 * apply if the stored number has moved since — a reservation at checkout, a
 * payment, another tab — because an admin edit is "set stock to 6", not
 * "subtract what I imagine has sold". The id is checked against the session's
 * authorisation, never trusted as ownership.
 */
export const editProductSchema = z
  .object({
    ...productFields,
    id: z.uuid("That piece could not be found."),
    expectedStock: z
      .string()
      .trim()
      .regex(/^\d+$/, "Reload the page and try again.")
      .transform(Number),
  })
  .refine(comparePriceAbovePrice, comparePriceIssue);

/**
 * Deleting is typed, not clicked: the slug has to be retyped. The schema only
 * checks that something was typed — the comparison needs the stored slug, so
 * the action does it.
 */
export const deleteProductSchema = z.object({
  id: z.uuid("That piece could not be found."),
  confirm: z.string().trim().min(1, "Type the slug to confirm."),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type EditProductInput = z.infer<typeof editProductSchema>;
