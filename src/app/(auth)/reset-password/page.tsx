"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { AuthForm } from "@/components/auth-form";
import { formError, initialFormState, invalidInput, type FormState } from "@/lib/form-state";
import { resetPasswordSchema } from "@/lib/validation/auth";

function subscribe(refresh: () => void) {
  window.addEventListener("hashchange", refresh);
  return () => window.removeEventListener("hashchange", refresh);
}

export default function ResetPassword() {
  const token = useSyncExternalStore(subscribe,
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "", () => null);
  const [done, setDone] = useState(false);

  async function changePassword(_: FormState, data: FormData) {
    const input = resetPasswordSchema.safeParse(Object.fromEntries(data));
    if (!input.success) return invalidInput(input.error);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: input.data.password }),
      });
      if (response.status === 429) return formError("Too many attempts. Please wait and try again.");
      if (response.status === 400) return formError("This link is invalid or expired. Request a new link.");
      if (!response.ok) throw new Error();
      history.replaceState(history.state, "", location.pathname);
      setDone(true);
      return initialFormState;
    } catch {
      return formError("Could not change your password. Please try again.");
    }
  }

  if (done) return (
    <>
      <h1 className="text-display-md mb-6">Password changed</h1>
      <Link className="link" href="/login">Sign in with your new password</Link>
    </>
  );

  return (
    <>
      <h1 className="text-display-md mb-6">Reset password</h1>
      {token === null ? <p>Loading…</p> : !token ? (
        <Link className="link" href="/forgot-password">Request a reset link</Link>
      ) : (
        <AuthForm checkout={false} action={changePassword}
          submitLabel="Change password" pendingLabel="Changing…"
          fields={[
            { name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 8 characters." },
            { name: "confirmPassword", label: "Confirm new password", type: "password", autoComplete: "new-password" },
          ]}
          footer={{ prompt: "Link expired?", href: "/forgot-password", linkLabel: "Request another" }}
        />
      )}
    </>
  );
}
