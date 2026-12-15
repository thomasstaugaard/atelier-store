"use client";

import { useActionState, useId } from "react";

import { initialFormState, type FormState } from "@/lib/form-state";

/**
 * Deleting a piece, confirmed by typing its slug.
 *
 * A typed confirmation rather than a dialog: `window.confirm` is unavailable
 * during a server render, is trivially click-through, and says nothing about
 * *which* piece is going. The server compares what was typed against the stored
 * slug, so this control is a convenience and not the check.
 *
 * Folded into a `<details>` so the destructive control is not the first thing
 * under a save button.
 */
export function AdminDeleteProduct({
  action,
  productId,
  slug,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  productId: string;
  slug: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const formId = useId();
  const errors = state.fieldErrors.confirm;

  return (
    <details className="border-line mt-12 border-t pt-6">
      <summary className="text-caps text-ink-muted cursor-pointer">
        Delete this piece
      </summary>

      <form action={formAction} noValidate className="mt-6 flex flex-col gap-4">
        <input type="hidden" name="id" value={productId} />

        {state.error ? (
          <p className="form-error" role="alert">
            {state.error}
          </p>
        ) : null}

        <p className="text-body-sm text-ink-muted">
          Removing a piece empties it out of every bag holding it. A piece that
          appears in a test order cannot be deleted; its order history keeps the
          reference.
        </p>

        <div className="field">
          <label className="label" htmlFor={`${formId}-confirm`}>
            Type {slug} to confirm
          </label>
          <input
            id={`${formId}-confirm`}
            className="input"
            name="confirm"
            type="text"
            autoComplete="off"
            aria-invalid={errors ? true : undefined}
            aria-describedby={errors ? `${formId}-confirm-error` : undefined}
            defaultValue=""
          />
          {errors ? (
            <p id={`${formId}-confirm-error`} className="field-error">
              {errors[0]}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          className="btn btn-outline btn-block"
          disabled={pending}
        >
          {pending ? "Deleting…" : "Delete permanently"}
        </button>
      </form>
    </details>
  );
}
