import { and, eq, gt, isNull, sql } from "drizzle-orm";

import { carts } from "./schema";

// A browser may retain an old token. Enforce expiry on the server as well.
export function activeGuestCart(token: string) {
  return and(
    eq(carts.token, token),
    eq(carts.status, "active"),
    isNull(carts.userId),
    gt(carts.expiresAt, sql`now()`),
  );
}
