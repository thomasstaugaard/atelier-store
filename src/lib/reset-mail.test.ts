// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { resetLink, resetMailConfigured } from "./reset-mail";
import { resetPasswordSchema } from "./validation/auth";

afterEach(() => { vi.unstubAllEnvs(); });

test("the reset token is confined to the browser fragment", () => {
  const url = new URL(resetLink("https://store.example", "one+two"));
  expect(url.pathname).toBe("/reset-password");
  expect(url.search).toBe("");
  expect(new URLSearchParams(url.hash.slice(1)).get("token")).toBe("one+two");
});

test("the local outbox cannot enable recovery in production", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("RESET_MAIL_DIR", "/tmp/example");
  vi.stubEnv("RESEND_API_KEY", "");
  expect(resetMailConfigured()).toBe(false);
});

test("password changes require a matching confirmation and the signup minimum", () => {
  const valid = (password: string, confirmPassword: string) =>
    resetPasswordSchema.safeParse({ password, confirmPassword }).success;
  expect(valid("short", "short")).toBe(false);
  expect(valid("long enough", "different")).toBe(false);
  expect(valid("long enough", "long enough")).toBe(true);
});
