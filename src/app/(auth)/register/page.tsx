import type { Metadata } from "next";

import { AuthForm } from "@/components/auth-form";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation/auth";

import { register } from "../actions";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create an Atalier account.",
};

export const instant = false;

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const checkout = (await searchParams).checkout === "1";
  return (
    <>
      <header className="mb-10">
        <p className="eyebrow">Account</p>
        <h1 className="text-display-md mt-3">Create account</h1>
        <p className="text-ink-muted mt-4">
          One account for the atelier — no newsletter unless you ask for one.
        </p>
      </header>

      <AuthForm
        checkout={checkout}
        action={register}
        submitLabel="Create account"
        pendingLabel="Creating account…"
        fields={[
          {
            name: "name",
            label: "Name",
            type: "text",
            autoComplete: "name",
            autoFocus: true,
          },
          {
            name: "email",
            label: "Email",
            type: "email",
            autoComplete: "email",
          },
          {
            name: "password",
            label: "Password",
            type: "password",
            autoComplete: "new-password",
            // The rule stated up front, from the same constant the schema and
            // Better Auth are configured with.
            hint: `At least ${PASSWORD_MIN_LENGTH} characters.`,
          },
          {
            name: "confirmPassword",
            label: "Confirm password",
            type: "password",
            autoComplete: "new-password",
          },
        ]}
        footer={{
          prompt: "Already have an account?",
          linkLabel: "Sign in",
          href: checkout ? "/login?checkout=1" : "/login",
        }}
      />
    </>
  );
}
