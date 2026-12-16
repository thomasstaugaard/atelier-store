// @vitest-environment node
import { expect, test } from "vitest";

import { escapeLikePattern, likeContains } from "./search";

/**
 * The term reaches Postgres as a parameter, so this is not about injection —
 * it is about meaning. An unescaped `%` or `_` in a search term turns a literal
 * search into a wildcard one, and `50% wool` would match anything beginning
 * "50".
 */

test("wildcards in a term are matched literally", () => {
  expect(escapeLikePattern("50% wool")).toBe("50\\% wool");
  expect(escapeLikePattern("over_shirt")).toBe("over\\_shirt");
  expect(escapeLikePattern("%_%")).toBe("\\%\\_\\%");
});

test("a trailing backslash cannot escape the pattern's own wildcard", () => {
  // Escaped first, so `likeContains` cannot produce `\%` from the caller's
  // backslash plus the pattern's closing wildcard.
  expect(escapeLikePattern("back\\slash")).toBe("back\\\\slash");
  expect(likeContains("trailing\\")).toBe("%trailing\\\\%");
});

test("an ordinary term is untouched", () => {
  expect(likeContains("linen overshirt")).toBe("%linen overshirt%");
  expect(likeContains("")).toBe("%%");
});
