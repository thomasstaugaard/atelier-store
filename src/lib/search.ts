/**
 * Pure helpers for catalogue search. No database, no React — the query module
 * is `server-only`, and these have to stay importable from a test and from the
 * form that states the limits.
 */

/** Bounds the LIKE pattern a visitor can send. Longer than any product name. */
export const SEARCH_QUERY_MAX_LENGTH = 80;

/** The soft cap on a result page, as on /new and a category listing. */
export const SEARCH_RESULT_LIMIT = 48;

/**
 * Escapes LIKE wildcards so a term is matched literally: a search for `50%`
 * means those three characters, not "50 followed by anything".
 *
 * Backslash is Postgres' default LIKE escape character, so no `ESCAPE` clause
 * is needed — but it has to be escaped first, or an input ending in one would
 * consume the wildcard that follows.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** The `%term%` pattern a contains-match uses. */
export function likeContains(value: string): string {
  return `%${escapeLikePattern(value)}%`;
}
