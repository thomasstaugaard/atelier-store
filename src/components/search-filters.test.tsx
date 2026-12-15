import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { makeCategory } from "@/test/fixtures";

import { SearchFilters } from "./search-filters";

/**
 * The form is the only part of search a test can reach: it is synchronous, so
 * Vitest renders it, while the page and the query are an async Server Component
 * and a database read.
 *
 * What matters here is the round trip. A shared URL has to come back as a
 * filled-in form, and a refused price has to stay editable with its message
 * attached to the input a screen reader lands on.
 */

const CATEGORIES = [
  makeCategory({ id: "category-knitwear", slug: "knitwear", name: "Knitwear" }),
  makeCategory({ id: "category-bags", slug: "bags", name: "Bags" }),
];

const EMPTY = {
  q: "",
  category: "",
  minPrice: "",
  maxPrice: "",
  inStock: false,
};

test("submits as a GET form to /search, so every result is a URL", () => {
  const { container } = render(
    <SearchFilters categories={CATEGORIES} values={EMPTY} errors={{}} />,
  );
  const form = container.querySelector("form");

  expect(form?.getAttribute("method")).toBe("get");
  expect(form?.getAttribute("action")).toBe("/search");
});

test("renders the current query back into its controls", () => {
  render(
    <SearchFilters
      categories={CATEGORIES}
      values={{
        q: "overshirt",
        category: "bags",
        minPrice: "100",
        maxPrice: "900",
        inStock: true,
      }}
      errors={{}}
    />,
  );

  expect(screen.getByLabelText<HTMLInputElement>("Search").value).toBe(
    "overshirt",
  );
  expect(screen.getByLabelText<HTMLSelectElement>("Category").value).toBe(
    "bags",
  );
  expect(screen.getByLabelText<HTMLInputElement>("Min price").value).toBe("100");
  expect(screen.getByLabelText<HTMLInputElement>("Max price").value).toBe("900");
  expect(
    screen.getByLabelText<HTMLInputElement>("In stock only").checked,
  ).toBe(true);
});

test("offers every category plus an unfiltered option", () => {
  render(<SearchFilters categories={CATEGORIES} values={EMPTY} errors={{}} />);

  const options = screen.getAllByRole("option").map((option) => [
    option.getAttribute("value"),
    option.textContent,
  ]);

  expect(options).toEqual([
    ["", "All categories"],
    ["knitwear", "Knitwear"],
    ["bags", "Bags"],
  ]);
});

test("a refused price keeps what was typed and names the problem", () => {
  render(
    <SearchFilters
      categories={CATEGORIES}
      values={{ ...EMPTY, maxPrice: "abc" }}
      errors={{ maxPrice: "Enter an amount like 120, or leave it empty." }}
    />,
  );

  const field = screen.getByLabelText<HTMLInputElement>("Max price");

  expect(field.value).toBe("abc");
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(field.getAttribute("aria-describedby")).toBe("search-maxPrice-error");
  expect(
    screen.getByText("Enter an amount like 120, or leave it empty.").id,
  ).toBe("search-maxPrice-error");
  // The field that was fine is not marked.
  expect(screen.getByLabelText("Min price").getAttribute("aria-invalid")).toBe(
    null,
  );
});

test("reset is a link to the bare route, not a form reset", () => {
  render(
    <SearchFilters
      categories={CATEGORIES}
      values={{ ...EMPTY, q: "overshirt" }}
      errors={{}}
    />,
  );

  expect(screen.getByRole("link", { name: "Reset" }).getAttribute("href")).toBe(
    "/search",
  );
  expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();
});
