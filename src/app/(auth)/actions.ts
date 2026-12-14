"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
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
 * session. The `nextCookies()` plugin in `src/lib/auth.ts` is what lets Better
 * Auth set its cookie from inside an action.
 *
 * `redirect()` throws to unwind the render, so each call sits *after* its
 * try/catch — inside one, the catch would swallow it and the form would look
 * like it had done nothing.
 *
 * Every failure path echoes back what was typed, minus the passwords, because
 * React empties an uncontrolled form once its action settles.
 */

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

  try {
    await auth.api.signUpEmail({
      body: { name, email, password },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      // Naming the clash is the usual trade on a sign-up form: refusing
      // without saying why is unusable, and the same fact is already
      // observable by trying to reset the password.
      if (
        error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
        error.body?.code === "USER_ALREADY_EXISTS"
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

    throw error;
  }

  redirect("/account");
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

  try {
    await auth.api.signInEmail({
      body: parsed.data,
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      // One message whichever half was wrong, and never attached to a single
      // field: "no account with that email" would turn this form into a way
      // to test whether an address is registered.
      return formError(
        "That email address and password do not match.",
        submitted,
      );
    }

    throw error;
  }

  redirect("/account");
}
