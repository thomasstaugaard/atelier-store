import Link from "next/link";
import type { Metadata } from "next";

import { AuthForm } from "@/components/auth-form";

import { login } from "../actions";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Atalier account.",
};

export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const checkout = (await searchParams).checkout === "1";
  return (
    <>
      <header className="mb-10">
        <p className="eyebrow">Account</p>
        <h1 className="text-display-md mt-3">Sign in</h1>
        <p className="text-ink-muted mt-4">
          Your order history, saved details and preferences.
        </p>
      </header>

      <AuthForm
        checkout={checkout}
        action={login}
        submitLabel="Sign in"
        pendingLabel="Signing in…"
        fields={[
          {
            name: "email",
            label: "Email",
            type: "email",
            autoComplete: "email",
            autoFocus: true,
          },
          {
            name: "password",
            label: "Password",
            type: "password",
            autoComplete: "current-password",
          },
        ]}
        footer={{
          prompt: "No account yet?",
          linkLabel: "Create one",
          href: checkout ? "/register?checkout=1" : "/register",
        }}
      />
      <p className="mt-5 text-center"><Link className="link" href="/forgot-password">Forgot your password?</Link></p>
    </>
  );
}
