import { SEARCH_QUERY_MAX_LENGTH } from "@/lib/search";
import { MAX_PRICE_CENTS, moneyToCents } from "@/lib/validation/admin";

/**
 * The search form's query string, validated into filters the query can run.
 *
 * Hand-rolled rather than zod because this parse has three outputs, not one: the
 * filters, the values the form re-renders with (what was typed, not what was
 * understood), and a message per field. Nothing here throws — a URL is shared,
 * edited and guessed at, so a bad parameter narrows nothing instead of being an
 * error page.
 *
 * `moneyToCents` is reused from `validation/admin.ts` on purpose: a second money
 * parser is the kind of pair that drifts.
 */

export type SearchFilters = {
  /** Empty means no term; the query then lists the catalogue. */
  q: string;
  categoryId: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  inStockOnly: boolean;
};

/** What the controls are rendered with, so a refused value stays editable. */
export type SearchFormValues = {
  q: string;
  category: string;
  minPrice: string;
  maxPrice: string;
  inStock: boolean;
};

export type SearchFieldErrors = Partial<
  Record<"minPrice" | "maxPrice", string>
>;

export type ParsedSearch = {
  filters: SearchFilters;
  values: SearchFormValues;
  errors: SearchFieldErrors;
  /** Whether anything narrows the catalogue, which is what the copy keys off. */
  active: boolean;
};

type RawParams = Record<string, string | string[] | undefined>;

/** `?q=a&q=b` is legal; the first value wins rather than the pair concatenating. */
function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function price(input: string): { cents: number | null; error?: string } {
  if (input === "") return { cents: null };

  const cents = moneyToCents(input);

  if (cents === null) {
    return {
      cents: null,
      error: "Enter an amount like 120, or leave it empty.",
    };
  }

  if (cents > MAX_PRICE_CENTS) {
    return { cents: null, error: "That amount is too high." };
  }

  return { cents };
}

export function parseSearch(
  params: RawParams,
  categories: { id: string; slug: string }[],
): ParsedSearch {
  const q = first(params.q)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_QUERY_MAX_LENGTH);
  // An unknown slug is dropped, not matched: it would otherwise return nothing
  // while the select showed "All categories".
  const category =
    categories.find((row) => row.slug === first(params.category)) ?? null;
  const minPrice = first(params.minPrice).trim();
  const maxPrice = first(params.maxPrice).trim();
  const inStockOnly = first(params.inStock) === "1";

  const min = price(minPrice);
  const max = price(maxPrice);
  const errors: SearchFieldErrors = {};

  if (min.error) errors.minPrice = min.error;
  if (max.error) errors.maxPrice = max.error;

  // An inverted range matches nothing by construction. Say so, and show the
  // results without the bounds rather than an empty grid that looks like stock.
  const inverted =
    min.cents !== null && max.cents !== null && max.cents < min.cents;

  if (inverted) errors.maxPrice = "The maximum must be above the minimum.";

  const minPriceCents = inverted ? null : min.cents;
  const maxPriceCents = inverted ? null : max.cents;

  return {
    filters: {
      q,
      categoryId: category?.id ?? null,
      minPriceCents,
      maxPriceCents,
      inStockOnly,
    },
    values: {
      q,
      category: category?.slug ?? "",
      minPrice,
      maxPrice,
      inStock: inStockOnly,
    },
    errors,
    active:
      q !== "" ||
      category !== null ||
      minPriceCents !== null ||
      maxPriceCents !== null ||
      inStockOnly,
  };
}
