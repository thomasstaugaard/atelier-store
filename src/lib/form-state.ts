import type { z } from "zod";
import { flattenError } from "zod";

/**
 * The shape every authentication form passes through `useActionState`.
 *
 * Kept out of the `"use server"` modules on purpose: a file with that
 * directive may only export async functions, so the shared type and its
 * initial value cannot live beside the actions that return them.
 */
export type FormState = {
  /** Form-level failure: a rejected sign-in, an address already registered. */
  error: string | null;
  /** Per-field messages, keyed by the input's `name` attribute. */
  fieldErrors: Record<string, string[] | undefined>;
  /**
   * What was typed, echoed back so a rejected submission does not empty the
   * form. React resets the uncontrolled inputs of a form with an `action` once
   * that action settles, so the values have to come back from the server to
   * survive. Passwords are never included.
   */
  values: Record<string, string>;
};

export const initialFormState: FormState = {
  error: null,
  fieldErrors: {},
  values: {},
};

/**
 * Turns a failed parse into form state.
 *
 * An issue carrying a `path` becomes a message under that input; one without a
 * path — nothing in these schemas produces one today — would otherwise vanish,
 * so it is promoted to the form-level error rather than dropped.
 */
export function invalidInput<T>(
  error: z.ZodError<T>,
  values: Record<string, string> = {},
): FormState {
  const flat = flattenError(error);

  return {
    error: flat.formErrors[0] ?? null,
    fieldErrors: flat.fieldErrors as FormState["fieldErrors"],
    values,
  };
}

export function formError(
  message: string,
  values: Record<string, string> = {},
): FormState {
  return { error: message, fieldErrors: {}, values };
}

export function fieldError(
  name: string,
  message: string,
  values: Record<string, string> = {},
): FormState {
  return { error: null, fieldErrors: { [name]: [message] }, values };
}
