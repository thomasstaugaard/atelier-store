"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";

import { addToBag } from "@/app/cart/actions";
import type { CatalogProduct } from "@/db/queries/catalog";
import {
  MAX_LINE_QUANTITY,
  initialCartActionState,
} from "@/lib/cart";
import { stockState } from "@/lib/product";

import { QuantityStepper } from "./quantity-stepper";

/**
 * The buy column's control, replacing the button that used to do nothing.
 *
 * A form, not a fetch: the quantity posts as form data, so this works with
 * JavaScript disabled — the stepper then simply cannot move off one.
 *
 * The disabled state here is a **hint and nothing more**. This page is
 * prerendered and its stock number came from the catalogue cache, which has an
 * hours-long life; the action re-reads `products.stock` inside the transaction
 * that writes, and is the only authority. It can refuse or clamp a request this
 * button appeared to allow, and says so in the line below.
 */
export function AddToBag({ product }: { product: CatalogProduct }) {
  const [state, formAction, pending] = useActionState(
    addToBag,
    initialCartActionState,
  );
  const [quantity, setQuantity] = useState(1);
  const messageId = useId();

  const soldOut = stockState(product) === "sold-out";
  // The cap the reader sees. Fresh stock is enforced by the action.
  const ceiling = Math.max(1, Math.min(MAX_LINE_QUANTITY, product.stock));

  return (
    <form action={formAction} className="mt-8">
      <input type="hidden" name="productId" value={product.id} />
      {/* The posted quantity. A `type="number"` input would be a second way to
          set it, and a hostile one — the action parses and clamps regardless. */}
      <input type="hidden" name="quantity" value={quantity} />

      {!soldOut ? (
        <div className="flex items-center gap-4">
          <span className="text-caps text-ink-muted">Quantity</span>
          <QuantityStepper
            value={quantity}
            max={ceiling}
            label={product.name}
            disabled={pending}
            onDecrease={() => setQuantity((current) => Math.max(1, current - 1))}
            onIncrease={() =>
              setQuantity((current) => Math.min(ceiling, current + 1))
            }
          />
        </div>
      ) : null}

      <button
        type="submit"
        disabled={soldOut || pending}
        aria-describedby={state.message ? messageId : undefined}
        className="btn btn-primary btn-block btn-lg mt-5"
      >
        {soldOut ? "Sold out" : pending ? "Adding…" : "Add to bag"}
      </button>

      {/* Announced rather than focused: the page does not navigate, so the
          only signal that anything happened is this line and the header count. */}
      {state.message ? (
        <p
          id={messageId}
          role="status"
          className={state.ok ? "field-hint" : "field-error"}
        >
          {state.message}
        </p>
      ) : state.ok ? (
        <p id={messageId} role="status" className="field-hint">
          Added to your bag.{" "}
          <Link href="/cart" className="link">
            View bag
          </Link>
        </p>
      ) : null}
    </form>
  );
}
