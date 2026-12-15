"use server";

import { redirect } from "next/navigation";
import { callAuthEndpoint } from "@/lib/auth-request";
import { formError, invalidInput, type FormState } from "@/lib/form-state";
import { resetMailConfigured } from "@/lib/reset-mail";
import { loginSchema } from "@/lib/validation/auth";

export async function requestReset(_: FormState, data: FormData): Promise<FormState> {
  const email = String(data.get("email") ?? "");
  const input = loginSchema.pick({ email: true }).safeParse({ email });
  if (!input.success) return invalidInput(input.error, { email });
  const unavailable = "Password reset is temporarily unavailable. Please try again later.";
  if (!resetMailConfigured()) return formError(unavailable);
  try {
    const result = await callAuthEndpoint("/request-password-reset", input.data);
    if (!result.ok) return formError(result.status === 429
      ? "Please wait a minute before requesting another link." : unavailable);
  } catch {
    return formError(unavailable);
  }
  redirect("/forgot-password?sent=1");
}
