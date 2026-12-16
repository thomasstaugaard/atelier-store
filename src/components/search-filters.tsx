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
  return (
    <form
      method="get"
      action="/search"
      className="border-line mt-6 flex flex-col gap-5 border-b pb-8"
    >
      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <div className="field">
          <label className="label" htmlFor="search-q">
            Search
          </label>
          <input
            id="search-q"
            className="input"
            type="search"
            name="q"
            defaultValue={values.q}
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            placeholder="Linen overshirt"
            autoComplete="off"
          />
          <p id="search-q-hint" className="field-hint">
            Matches a name or a description.
          </p>
        </div>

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
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-[1fr_1fr_auto]">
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

        <div className="flex items-center gap-3 sm:col-span-2 md:col-span-1 md:self-center md:pt-6">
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

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary">
          Search
        </button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Reset needs a fresh form even when already at /search. */}
        <a href="/search" className="btn btn-ghost">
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
