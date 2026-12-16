"use server";

import { redirect } from "next/navigation";

import { callAuthEndpoint } from "@/lib/auth-request";
import { mergeGuestCartFor } from "@/lib/cart-merge";
import {
  fieldError,
  formError,
  invalidInput,
  type FormState,
} from "@/lib/form-state";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

/**
 * Sign-up and sign-in, as Server Actions.
 *
 * Deliberately not `authClient.signIn` from the browser: running them here
 * keeps the password out of a client-side fetch, puts validation where it
 * cannot be skipped, and leaves the server as the only thing that can mint a
 * session.
 *
 * Both go through `callAuthEndpoint`, which dispatches via `auth.handler`
 * rather than calling `auth.api.*` directly. That is what subjects these two
 * forms to Better Auth's own throttling — three attempts per ten seconds — and
 * to the router's origin check. See `src/lib/auth-request.ts` for why the
 * shorter call does neither.
 *
 * `redirect()` throws to unwind the render, so each call sits *after* the
 * result has been inspected — inside a `try` it would be caught, and the form
 * would look like it had done nothing.
 *
 * Every failure path echoes back what was typed, minus the passwords, because
 * React empties an uncontrolled form once its action settles.
 *
 * Each success path then absorbs the visitor's guest bag into the account —
 * server-side, before the redirect, and therefore working with JavaScript
 * disabled. Nothing else in the file moves.
 */

/** Shown for a throttled attempt, on both forms. */
const THROTTLED =
  "Too many attempts. Wait a few seconds and try again.";

/**
 * Moves the guest bag into the account that was just established.
 *
 * `result.userId` comes from the handler's own response, not from the form and
 * not from a session read: `headers()` in a Server Action holds the *incoming*
 * request's headers, so the session this very call created is not visible there
 * yet. Taking the id from Better Auth's verified response is what makes the
 * write safe to scope.
 *
 * Failures are logged and swallowed on purpose. A bag that could not be merged
 * is not a reason to refuse a sign-in the library already completed, and the
 * cookie is still in the jar — the next bag action merges it, because
 * `reconcileGuestCart` is idempotent.
 */
async function absorbGuestBag(userId: string | null): Promise<void> {
  if (!userId) return;

  try {
    await mergeGuestCartFor(userId);
  } catch (error) {
    console.error("[auth] could not merge the guest cart", error);
  }
}

/** FormData yields `File | string | null`; the schemas want a string. */
function field(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

export async function register(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const submitted = {
    name: field(formData, "name"),
    email: field(formData, "email"),
  };

  const parsed = registerSchema.safeParse({
    ...submitted,
    password: field(formData, "password"),
    confirmPassword: field(formData, "confirmPassword"),
  });

  if (!parsed.success) return invalidInput(parsed.error, submitted);

  const { name, email, password } = parsed.data;
  const result = await callAuthEndpoint("/sign-up/email", {
    name,
    email,
    password,
  });

  if (!result.ok) {
    if (result.status === 429) return formError(THROTTLED, submitted);

    // Naming the clash is the usual trade on a sign-up form: refusing without
    // saying why is unusable, and the same fact is already observable by
    // trying to reset the password. Kept deliberately.
    if (
      result.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
      result.code === "USER_ALREADY_EXISTS"
    ) {
      return fieldError(
        "email",
        "An account already exists for this email address.",
        submitted,
      );
    }

    return formError(
      "That account could not be created. Check the details and try again.",
      submitted,
    );
  }

  await absorbGuestBag(result.userId);

  redirect(formData.get("checkout") === "1" ? "/checkout" : "/account");
}

export async function login(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const submitted = { email: field(formData, "email") };

  const parsed = loginSchema.safeParse({
    ...submitted,
    password: field(formData, "password"),
  });

  if (!parsed.success) return invalidInput(parsed.error, submitted);

  const result = await callAuthEndpoint("/sign-in/email", parsed.data);

  if (!result.ok) {
    if (result.status === 429) return formError(THROTTLED, submitted);

    // Only a genuinely rejected credential gets the credential message, and it
    // never names which half was wrong: "no account with that email" would
    // turn this form into a way to test whether an address is registered.
    if (result.code === "INVALID_EMAIL_OR_PASSWORD") {
      return formError(
        "That email address and password do not match.",
        submitted,
      );
    }

    // Everything else is a service failure wearing an auth status — most
    // notably FAILED_TO_CREATE_SESSION, which Better Auth throws as
    // UNAUTHORIZED when the password was *correct* and the session insert
    // failed (`dist/api/routes/sign-in.mjs:358`). Telling that visitor their
    // password is wrong sends them to retype a password that is already
    // right.
    return formError(
      "Something went wrong signing you in. This is not your password — try again in a moment.",
      submitted,
    );
  }

  await absorbGuestBag(result.userId);

  redirect(formData.get("checkout") === "1" ? "/checkout" : "/account");
}
