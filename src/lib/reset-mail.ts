import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { after } from "next/server";
import { env } from "./env";

function outbox() {
  const dir = process.env.RESET_MAIL_DIR;
  if (process.env.NODE_ENV !== "development" || !dir || !path.isAbsolute(dir)) return;
  const relative = path.relative(process.cwd(), dir);
  if (relative.startsWith(".." + path.sep)) return dir;
}

export function resetMailConfigured() {
  return Boolean(outbox() || (process.env.RESEND_API_KEY && process.env.RESET_FROM_EMAIL));
}

// Use the configured origin regardless of a caller's redirectTo. The fragment
// stays in the browser, outside the URL received by HTTP access logs.
export function resetLink(origin: string, token: string) {
  const url = new URL("/reset-password", origin);
  url.hash = new URLSearchParams({ token }).toString();
  return url.href;
}

export async function sendResetPassword({ user, token }: {
  user: { email: string }; token: string;
}) {
  const text = [
    "Use this link within 30 minutes to change your Atalier password.",
    resetLink(env.appUrl, token),
    "If you did not request this change, you can ignore this email.",
  ].join("\n\n");

  after(async () => {
    try {
      const dir = outbox();
      if (dir) {
        await mkdir(dir, { recursive: true, mode: 0o700 });
        const file = path.join(/* turbopackIgnore: true */ dir, randomUUID() + ".txt");
        await writeFile(/* turbopackIgnore: true */ file, text, { flag: "wx", mode: 0o600 });
        return;
      }
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.RESET_FROM_EMAIL,
          to: [user.email],
          subject: "Reset your Atalier password",
          text,
        }),
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
      if (!response.ok) throw new Error();
    } catch {
      console.error("[auth] Password reset mail delivery failed.");
    }
  });
}
