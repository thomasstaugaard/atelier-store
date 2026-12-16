"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useId } from "react";
import { useFormStatus } from "react-dom";

import { removeLine, updateLineQuantity } from "@/app/cart/actions";
import {
  MAX_LINE_QUANTITY,
  initialCartActionState,
  type CartLine,
} from "@/lib/cart";
import { formatPrice } from "@/lib/product";

import { QuantityStepper } from "./quantity-stepper";

/**
 * One line of the bag: frame, name, price, quantity and removal.
 *
 * Two forms side by side rather than one with two submitters — a form cannot be
 * nested, and the quantity and the removal have separate pending and error
 * states, which is what lets a failed removal keep its message while the
 * stepper beside it still works.
 *
 * The stepper shows the submitted number while the write is in flight, so it
 * does not stall on a round trip, and falls back to the stored quantity the
 * moment the action settles — `refresh()` then re-renders this row from the
 * database. The in-flight number is never used for the line total: a value that
 * may be about to be clamped has no business in the money column.
 *
 * That optimism comes from `useFormStatus` rather than `useOptimistic` on
 * purpose. `useOptimistic` has to be written from inside the action, which means
 * passing an inline function to `action` — and an inline client function is not
 * a server reference, so React cannot render the hidden action fields that make
 * the form work with JavaScript disabled. Measured: with the inline wrapper, a
 * no-script quantity submit posted to the page and changed nothing.
 */
export function CartLineItem({ line }: { line: CartLine }) {
  const [quantityState, changeQuantity, quantityPending] = useActionState(
    updateLineQuantity,
    initialCartActionState,
  );
  const [removeState, remove, removePending] = useActionState(
    removeLine,
    initialCartActionState,
  );
  const messageId = useId();

  const soldOut = line.stock <= 0;
  const ceiling = Math.max(1, Math.min(MAX_LINE_QUANTITY, line.stock));
  const message = quantityState.message ?? removeState.message;
  const failed = quantityState.ok === false || removeState.ok === false;

  return (
    <li className="border-line grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-4 border-b py-6 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-6">
      <Link
        href={`/products/${line.slug}`}
        aria-label={line.name}
        className="aspect-product relative block no-underline"
      >
        {line.image ? (
          <Image
            src={line.image.url}
            alt={line.image.alt}
            fill
            sizes="96px"
            className={`object-cover${soldOut ? " opacity-60" : ""}`}
          />
        ) : null}
      </Link>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div>
            <p className="eyebrow">{line.categoryName}</p>
            <h3 className="text-body-sm mt-1.5 font-sans">
              <Link href={`/products/${line.slug}`} className="link-quiet">
                {line.name}
              </Link>
            </h3>
            <p className="price mt-1.5">{formatPrice(line.unitPriceCents)}</p>
          </div>

          {/* The total is read from the server's view of the line, never from
              the optimistic quantity — a number that may be about to revert
              has no business in the money column. */}
          <p className="price text-right whitespace-nowrap">
            {formatPrice(line.lineTotalCents)}
          </p>
        </div>

        <LineIssues line={line} />

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <form action={changeQuantity}>
            <input type="hidden" name="itemId" value={line.id} />
            <LineStepper
              line={line}
              max={ceiling}
              disabled={soldOut || quantityPending || removePending}
            />
          </form>

          <form action={remove}>
            <input type="hidden" name="itemId" value={line.id} />
            <button
              type="submit"
              className="btn btn-ghost btn-sm -ml-3"
              disabled={removePending}
              aria-describedby={message ? messageId : undefined}
            >
              {removePending ? "Removing…" : "Remove"}
            </button>
          </form>
        </div>

        {message ? (
          <p
            id={messageId}
            role="status"
            className={failed ? "field-error" : "field-hint"}
          >
            {message}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * The stepper, reading its own form's pending submission.
 *
 * Separate from the line so the hook can see the form it sits inside:
 * `useFormStatus` reports the nearest enclosing form, and a component that
 * rendered the form could only ever report the one above it.
 */
function LineStepper({
  line,
  max,
  disabled,
}: {
  line: CartLine;
  max: number;
  disabled: boolean;
}) {
  const { pending, data } = useFormStatus();
  const submitted = Number(data?.get("quantity"));
  const value = pending && Number.isFinite(submitted) ? submitted : line.quantity;

  return (
    <QuantityStepper
      mode="submit"
      value={value}
      max={max}
      label={line.name}
      disabled={disabled || pending}
      busy={pending}
    />
  );
}

/**
 * What the shop has to tell the reader about this line. Derived on the server
 * from fresh stock and the live price, so it cannot disagree with the totals.
 */
function LineIssues({ line }: { line: CartLine }) {
  if (line.issues.length === 0) return null;

  return (
    <ul className="text-body-sm flex flex-col gap-1">
      {line.issues.map((issue) => {
        if (issue.kind === "sold-out") {
          return (
            <li key="sold-out" className="text-sale">
              Sold out — remove it to continue.
            </li>
          );
        }

        if (issue.kind === "reduced") {
          return (
            <li key="reduced" className="text-sale">
              Only {issue.available} left. Your bag will be charged for{" "}
              {issue.available}.
            </li>
          );
        }

        return (
          <li key="price-changed" className="text-ink-muted">
            Was {formatPrice(issue.addedUnitPriceCents ?? 0)} when added, now{" "}
            {formatPrice(issue.unitPriceCents ?? 0)}.
          </li>
        );
      })}
    </ul>
  );
}
