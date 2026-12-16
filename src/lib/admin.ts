import { timingSafeEqual } from "node:crypto";

import { env } from "./env";

/**
 * Who counts as an administrator.
 *
 * One rule, in one pure function, so it can be read and tested without a
 * session, a request or a database: the authenticated user id must equal the
 * server-only `ADMIN_USER_ID`. There is no role column, no claim on the
 * session and nothing a request can set — self-assignment is impossible
 * because the only input that decides this comes from the environment.
 *
 * Deny by default, in every degenerate case: no configured id, a blank one, no
 * signed-in user. A storefront with the variable unset simply has no
 * administrator, and `/admin` answers as though it were not there.
 *
 * The guard that applies this lives in `src/lib/dal.ts`, with the rest of the
 * session reads. This file stays free of `next/*` and of `server-only` so the
 * policy is importable from a test.
 */
export function isAdminUser(userId: string | null | undefined): boolean {
  const configured = env.adminUserId;

  if (!configured || !userId) return false;

  const expected = Buffer.from(configured, "utf8");
  const actual = Buffer.from(userId.trim(), "utf8");

  // Not a secret, so this is belt and braces rather than a requirement — but
  // `timingSafeEqual` needs equal lengths, and an id of a different length is
  // already a mismatch.
  if (expected.length !== actual.length) return false;

  return timingSafeEqual(expected, actual);
}

/** Whether an administrator exists at all. Drives the "not configured" notice. */
export function adminConfigured(): boolean {
  return env.adminUserId !== "";
}
