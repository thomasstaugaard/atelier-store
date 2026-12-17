import type { CategoryRow } from "@/db/schema";
import { SEARCH_QUERY_MAX_LENGTH } from "@/lib/search";
import type {
  SearchFieldErrors,
  SearchFormValues,
} from "@/lib/validation/search";

/**
 * The search form: a plain GET form, so every result page is a URL that can be
 * shared, bookmarked and reloaded, and so it works with no JavaScript. No
 * `"use client"` and no `useId` — one form per page, so fixed ids are safe.
 *
 * Fields carry what was typed, not what was understood, so a refused price
 * stays on screen beside its message.
 */
export function SearchFilters({
  categories,
  values,
  errors,
}: {
  categories: CategoryRow[];
  values: SearchFormValues;
  errors: SearchFieldErrors;
}) {
  const expanded = Boolean(values.category || values.minPrice || values.maxPrice || values.inStock);

  return (
    <form
      method="get"
      action="/search"
      className="border-line mt-5 border-b pb-2"
    >
      <div className="flex items-stretch gap-2">
        <div className="field min-w-0 flex-1">
          <label className="sr-only" htmlFor="search-q">
            Search
          </label>
          <input
            id="search-q"
            className="input"
            type="search"
            name="q"
            defaultValue={values.q}
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            placeholder="Find a piece"
            autoComplete="off"
          />
        </div>
        <button type="submit" className="btn btn-primary px-4 sm:px-8">
          Search
        </button>
      </div>
      <div className="relative mt-2">
        <details open={expanded} className="group">
          <summary className="text-caps flex min-h-12 w-fit cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
            Filters
            <span aria-hidden="true" className="text-lg group-open:hidden">+</span>
            <span aria-hidden="true" className="hidden text-lg group-open:inline">−</span>
          </summary>
          <div className="grid gap-4 pt-2 pb-5 md:grid-cols-[2fr_3fr]">
            <div className="field">
              <label className="label" htmlFor="search-category">
                Category
              </label>
              <select
                id="search-category"
                className="input"
                name="category"
                defaultValue={values.category}
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 grid-cols-2 md:grid-cols-[1fr_1fr_auto]">
              <PriceField
                name="minPrice"
                label="Min price"
                value={values.minPrice}
                error={errors.minPrice}
              />
              <PriceField
                name="maxPrice"
                label="Max price"
                value={values.maxPrice}
                error={errors.maxPrice}
              />
              <div className="flex items-center gap-3 col-span-2 md:col-span-1 md:self-center md:pt-6">
                <input
                  id="search-stock"
                  className="size-4"
                  type="checkbox"
                  name="inStock"
                  value="1"
                  defaultChecked={values.inStock}
                />
                <label className="label" htmlFor="search-stock">
                  In stock only
                </label>
              </div>
            </div>
          </div>
          <button type="submit" className="btn btn-primary mb-4">Apply filters</button>
        </details>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Reset also clears unsaved edits. */}
        <a href="/search" className="text-caps absolute top-0 right-0 flex min-h-12 items-center underline underline-offset-4">
          Reset
        </a>
      </div>
    </form>
  );
}

function PriceField({
  name,
  label,
  value,
  error,
}: {
  name: "minPrice" | "maxPrice";
  label: string;
  value: string;
  error: string | undefined;
}) {
  const id = `search-${name}`;

  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="input"
        type="text"
        inputMode="decimal"
        name={name}
        defaultValue={value}
        placeholder="USD"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
