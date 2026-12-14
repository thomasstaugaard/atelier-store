"use client";

import Link from "next/link";
import { useActionState, useId } from "react";

import { initialFormState, type FormState } from "@/lib/form-state";

/**
 * The sign-in and sign-up form.
 *
 * One component for both, driven by a field descriptor, because they differ
 * only in which inputs they carry and where they send you afterwards — two
 * near-identical forms would drift apart on the details that matter here
 * (error wiring, pending state, autocomplete hints).
 *
 * The action is passed in rather than imported: a client component may hold a
 * reference to a Server Action but must not import a `"use server"` module's
 * siblings, and this keeps the component itself free of either page's wiring.
 */

export type AuthField = {
  name: string;
  label: string;
  type: "text" | "email" | "password";
  /** Browser hint. `new-password` suppresses the "save password?" prompt on
   *  the confirmation field while still offering generation on the first. */
  autoComplete: string;
  /** Rendered under the input, until an error replaces it. */
  hint?: string;
  autoFocus?: boolean;
};

export function AuthForm({
  checkout,
  action,
  fields,
  submitLabel,
  pendingLabel,
  footer,
}: {
  checkout: boolean;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields: AuthField[];
  submitLabel: string;
  pendingLabel: string;
  footer: { prompt: string; linkLabel: string; href: string };
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  // Namespaced so two forms on one page could not collide on `email-error`.
  const formId = useId();

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      {checkout ? <input type="hidden" name="checkout" value="1" /> : null}
      {/* Announced when it appears, since submitting moves focus nowhere. */}
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}

      {fields.map((field) => {
        const errors = state.fieldErrors[field.name];
        const errorId = `${formId}-${field.name}-error`;
        const hintId = `${formId}-${field.name}-hint`;

        return (
          <div key={field.name} className="field">
            <label className="label" htmlFor={`${formId}-${field.name}`}>
              {field.label}
            </label>

            <input
              id={`${formId}-${field.name}`}
              className="input"
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              autoFocus={field.autoFocus}
              // Not `required`: the browser's own bubble would pre-empt the
              // server's message, and the server is the one that decides.
              aria-invalid={errors ? true : undefined}
              aria-describedby={
                errors ? errorId : field.hint ? hintId : undefined
              }
              // React empties an uncontrolled form once its action settles,
              // so a rejected submission would wipe the email the reader just
              // typed. The action sends the values back; passwords are not
              // among them and are retyped.
              defaultValue={state.values[field.name] ?? ""}
            />

            {errors ? (
              <p id={errorId} className="field-error">
                {errors[0]}
              </p>
            ) : field.hint ? (
              <p id={hintId} className="field-hint">
                {field.hint}
              </p>
            ) : null}
          </div>
        );
      })}

      <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </button>

      <p className="text-body-sm text-ink-muted text-center">
        {footer.prompt}{" "}
        <Link href={footer.href} className="link">
          {footer.linkLabel}
        </Link>
      </p>
    </form>
  );
}
