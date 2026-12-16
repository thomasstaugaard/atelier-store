import "server-only";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

import { CART_COOKIE_NAME, CART_TTL_DAYS } from "./cart";
import { env } from "./env";

/**
 * The only module that knows the guest bag cookie exists.
 *
 * The cookie carries an opaque token and nothing else: no bag id, no quantity,
 * no price. It is not a session and grants no account access, so losing it
 * costs a visitor their bag and nothing more.
 *
 * Writing a cookie is only legal from a Server Action or a Route Handler, never
 * during a render. That is why a read never creates a token: a bag row — and
 * the cookie naming it — appears on the first deliberate write, which keeps
 * crawlers and prefetches from filling the table with empty bags.
 */

/** 256 bits, so tokens are not enumerable and collisions are not a concern. */
export function newCartToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function readCartToken(): Promise<string | null> {
  const store = await cookies();

  return store.get(CART_COOKIE_NAME)?.value ?? null;
}

/**
 * `lax` rather than `strict`: the bag should still be there when a visitor
 * arrives from an external link, and Next's own origin check plus the
 * `trustedOrigins` in `src/lib/auth.ts` are what stand between a cross-site
 * POST and a Server Action.
 */
export async function writeCartToken(token: string): Promise<void> {
  const store = await cookies();

  store.set(CART_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: CART_TTL_DAYS * 24 * 60 * 60,
  });
}

/**
 * Dropped once a guest bag has been absorbed into a member bag. A signed-in
 * customer therefore holds no bag cookie, and signing out leaves an empty guest
 * bag rather than a copy of someone's items.
 */
export async function clearCartToken(): Promise<void> {
  const store = await cookies();

  store.delete(CART_COOKIE_NAME);
}
