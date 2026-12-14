import type { Metadata } from "next";

import { AuthForm } from "@/components/auth-form";

import { login } from "../actions";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Atalier account.",
};

/**
 * Static: the form is the same markup for everyone, and the session is read
 * only by the header. Nothing here touches the request, so the page
 * prerenders and the action runs on submit.
 */
export default function LoginPage() {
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
          href: "/register",
        }}
      />
    </>
  );
}
