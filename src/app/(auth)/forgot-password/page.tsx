import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { requestReset } from "./actions";

export const instant = false;
export const metadata = { title: "Forgot password" };

export default async function ForgotPassword({ searchParams }: PageProps<"/forgot-password">) {
  const sent = (await searchParams).sent === "1";
  return (
    <>
      <h1 className="text-display-md mb-6">{sent ? "Check your inbox" : "Forgot your password?"}</h1>
      {sent ? (
        <>
          <p role="status">If an account matches that email, a reset link will arrive shortly. It expires in 30 minutes.</p>
          <Link href="/login" className="link mt-6 inline-block">Return to sign in</Link>
        </>
      ) : (
        <AuthForm checkout={false} action={requestReset}
          fields={[{ name: "email", label: "Account email", type: "email", autoComplete: "email" }]}
          submitLabel="Send reset link" pendingLabel="Requesting…"
          footer={{ prompt: "Remembered it?", href: "/login", linkLabel: "Sign in" }}
        />
      )}
    </>
  );
}
