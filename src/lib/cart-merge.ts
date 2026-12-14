import "server-only";

import { reconcileGuestCart } from "@/db/mutations/cart";

import { clearCartToken, readCartToken } from "./cart-session";
import { getSessionUserId } from "./dal";

/**
 * Absorbing a guest bag into the account that just signed in.
 *
 * A plain server module rather than a `"use server"` export, and that is the
 * point: every export of an actions file is a callable endpoint, so a merge
 * action taking a user id would let anyone POST a guest token into somebody
 * else's account. The id comes from the server — either the response Better
 * Auth's own handler produced for the sign-in, or the live session — and never
 * from a request body.
 *
 * Called from three places, all of them server-side:
 *   `src/app/(auth)/actions.ts`  right after a successful sign-in or sign-up,
 *                                with the id that call established.
 *   `src/app/cart/actions.ts`    at the top of every bag action, so a sign-in
 *                                path added later cannot silently skip it.
 *
 * Repeating it is cheap and safe: `reconcileGuestCart` bails out unless the
 * guest bag is still active and unclaimed, so a second run is one indexed
 * lookup rather than a doubled quantity.
 *
 * When a second sign-in path arrives (OAuth, a magic link), the durable home
 * for this is `databaseHooks.session.create.after` in `src/lib/auth.ts`, which
 * catches every path at once; the call in the account actions then comes out.
 */
export async function mergeGuestCartFor(userId: string): Promise<void> {
  const token = await readCartToken();

  if (!token) return;

  await reconcileGuestCart({ userId, token });

  // Unconditional, and after the transaction has committed — only an action can
  // write cookies. A signed-in customer should hold no bag cookie at all, so a
  // token naming an already-merged or vanished bag is dropped as well.
  await clearCartToken();
}

/**
 * The same, for a caller that has no freshly established id of its own: resolve
 * the live session and merge if someone is signed in.
 */
export async function mergeGuestCartForSession(): Promise<void> {
  const token = await readCartToken();

  if (!token) return;

  const userId = await getSessionUserId();

  if (!userId) return;

  await mergeGuestCartFor(userId);
}
