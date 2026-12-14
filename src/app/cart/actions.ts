"use server";

import { refresh } from "next/cache";

import {
  addItemToCart,
  clearCart,
  removeCartItem,
  setCartItemQuantity,
  type CartOwner,
  type CartWriteResult,
} from "@/db/mutations/cart";
import { MAX_LINE_QUANTITY, type CartActionState } from "@/lib/cart";
import { mergeGuestCartForSession } from "@/lib/cart-merge";
import { newCartToken, readCartToken, writeCartToken } from "@/lib/cart-session";
import { getSessionUserId } from "@/lib/dal";
import {
  addToCartSchema,
  removeItemSchema,
  setQuantitySchema,
} from "@/lib/validation/cart";

/**
 * The bag's Server Actions.
 *
 * Every one of them follows the same four steps: parse the input, resolve who
 * is writing, write inside a transaction, then `refresh()`. None of them throws
 * for an expected outcome — "sold out" and "only two left" are states of the
 * shop, not exceptions — so each returns a `CartActionState` the control under
 * it can render, in the spirit of `src/lib/form-state.ts`.
 *
 * What is *not* accepted from the caller: a cart id, a price, a total, or a
 * user id. Ownership is re-derived on every write from the live session plus
 * the httpOnly cookie, which is what makes a leaked item id worthless — it is
 * matched against the resolved bag, so it addresses nothing on its own.
 *
 * `refresh()` rather than `revalidateTag()`: a bag write invalidates nothing in
 * the catalogue caches. It reruns exactly the dynamic work — the header badge
 * and the bag page — in the same round trip as the action.
 *
 * Actions are reachable outside the UI, so each input is parsed by
 * `src/lib/validation/cart.ts` before anything reaches the database, and the
 * database's own checks (`cart_items_quantity_range`, the unique indexes) stand
 * behind that.
 */

/** FormData yields `File | string | null`; the schemas want a string. */
function field(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * Who is writing, and a spare token in case a guest bag has to be created.
 *
 * The merge runs first and every time: cheap when there is nothing to merge,
 * and it means a sign-in path added later cannot leave a guest bag stranded.
 */
async function resolveOwner(): Promise<CartOwner> {
  await mergeGuestCartForSession();

  const [userId, token] = await Promise.all([
    getSessionUserId(),
    readCartToken(),
  ]);

  return { userId, token, newToken: newCartToken() };
}

/** Turns a mutation result into something to show under the control. */
async function settle(result: CartWriteResult): Promise<CartActionState> {
  if (result.issuedToken) await writeCartToken(result.issuedToken);

  if (!result.ok) {
    const message = {
      "not-found": "That piece is no longer available.",
      "sold-out": "That piece has just sold out.",
      "cart-full": "Your bag is full. Remove a piece before adding another.",
      empty: "Your bag is already empty.",
    }[result.reason];

    return { ok: false, message, quantity: null };
  }

  refresh();

  const message =
    result.clamped === "stock"
      ? `Only ${result.quantity} left — your bag was adjusted.`
      : result.clamped === "max"
        ? `Up to ${MAX_LINE_QUANTITY} of a piece per order.`
        : null;

  return { ok: true, message, quantity: result.quantity };
}

export async function addToBag(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const parsed = addToCartSchema.safeParse({
    productId: field(formData, "productId"),
    quantity: Number(field(formData, "quantity")),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "That could not be added.",
      quantity: null,
    };
  }

  const owner = await resolveOwner();

  return settle(
    await addItemToCart({
      owner,
      productId: parsed.data.productId,
      quantity: parsed.data.quantity,
    }),
  );
}

export async function updateLineQuantity(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const parsed = setQuantitySchema.safeParse({
    itemId: field(formData, "itemId"),
    quantity: Number(field(formData, "quantity")),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "That could not be changed.",
      quantity: null,
    };
  }

  const owner = await resolveOwner();

  return settle(
    await setCartItemQuantity({
      owner,
      itemId: parsed.data.itemId,
      quantity: parsed.data.quantity,
    }),
  );
}

export async function removeLine(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const parsed = removeItemSchema.safeParse({
    itemId: field(formData, "itemId"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "That line could not be removed.",
      quantity: null,
    };
  }

  const owner = await resolveOwner();

  return settle(await removeCartItem({ owner, itemId: parsed.data.itemId }));
}

/**
 * Empties the bag.
 *
 * Posted by a plain form rather than through `useActionState`: there is nothing
 * to validate — the bag is resolved, never passed — and nothing useful to say
 * afterwards that the emptied page does not already say. Emptying an empty bag
 * is a no-op, not an error.
 */
export async function emptyBag(): Promise<void> {
  const owner = await resolveOwner();
  const result = await clearCart({ owner });

  if (result.ok) refresh();
}
