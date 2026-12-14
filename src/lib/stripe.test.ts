// @vitest-environment node
import { randomBytes } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { stripeClient, verifiedEvent, testPaymentsConfigured } from "./stripe";
import { exactPrice } from "./order";

afterEach(() => vi.unstubAllEnvs());

test("checkout requires a test key and webhook secret", () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_invalid");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_invalid");
  expect(testPaymentsConfigured()).toBe(false);
  expect(stripeClient).toThrow();
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_dummy");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
  expect(testPaymentsConfigured()).toBe(false);
});

test("verify the original body and reject altered or live events", () => {
  const secret = "whsec_" + randomBytes(24).toString("hex");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_dummy");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
  const sign = (payload: string) => stripeClient().webhooks.generateTestHeaderString({ payload, secret });
  const raw = JSON.stringify({ object: "event", type: "checkout.session.completed", livemode: false });
  expect(verifiedEvent(raw, sign(raw)).type).toBe("checkout.session.completed");
  expect(() => verifiedEvent(raw + " ", sign(raw))).toThrow();
  const live = JSON.stringify({ object: "event", livemode: true });
  expect(() => verifiedEvent(live, sign(live))).toThrow();
});

test("checkout preserves cents", () => {
  expect(exactPrice(12950)).toBe("$129.50");
});
