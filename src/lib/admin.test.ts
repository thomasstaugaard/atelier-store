// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";

import { adminConfigured, isAdminUser } from "./admin";

/**
 * The access rule, and nothing else: no session, no database. What these cover
 * is that every way of *not* being the administrator is a refusal, because the
 * whole feature rests on this one comparison.
 */

const ADMIN = "KzQ8m1wN4r7pVb2x0dLsYfHcJtEuAg6Z";

afterEach(() => vi.unstubAllEnvs());

test("no configured id means no administrator", () => {
  vi.stubEnv("ADMIN_USER_ID", undefined);
  expect(adminConfigured()).toBe(false);
  expect(isAdminUser(ADMIN)).toBe(false);

  // Blank or whitespace is treated as unset, not as an id to match against —
  // otherwise `ADMIN_USER_ID=" "` would admit a user whose id is a space.
  vi.stubEnv("ADMIN_USER_ID", "   ");
  expect(adminConfigured()).toBe(false);
  expect(isAdminUser("   ")).toBe(false);
  expect(isAdminUser("")).toBe(false);
});

test("only the configured id is the administrator", () => {
  vi.stubEnv("ADMIN_USER_ID", ADMIN);

  expect(adminConfigured()).toBe(true);
  expect(isAdminUser(ADMIN)).toBe(true);
  // Surrounding whitespace survives a copy-paste into an env file on both sides.
  expect(isAdminUser(`  ${ADMIN}  `)).toBe(true);

  expect(isAdminUser(null)).toBe(false);
  expect(isAdminUser(undefined)).toBe(false);
  expect(isAdminUser("")).toBe(false);
  expect(isAdminUser(ADMIN.toLowerCase())).toBe(false);
  expect(isAdminUser(ADMIN.slice(0, -1))).toBe(false);
  expect(isAdminUser(`${ADMIN}0`)).toBe(false);
  expect(isAdminUser(`${ADMIN}\n`)).toBe(true); // trimmed, like the variable
  expect(isAdminUser("admin")).toBe(false);
});

test("the environment is read on every call, not captured at import", () => {
  vi.stubEnv("ADMIN_USER_ID", "someone-else");
  expect(isAdminUser(ADMIN)).toBe(false);

  vi.stubEnv("ADMIN_USER_ID", ADMIN);
  expect(isAdminUser(ADMIN)).toBe(true);
});
