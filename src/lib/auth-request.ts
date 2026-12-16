import "server-only";

import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { cookies, headers } from "next/headers";

import { auth } from "./auth";
import { env } from "./env";

/**
 * Calls a Better Auth endpoint through `auth.handler`, from a Server Action.
 *
 * Why not `auth.api.signInEmail(...)` directly, which is shorter: the rate
 * limiter is installed as the router's `onRequest` hook
 * (`better-auth/dist/api/index.mjs:175`), and `auth.api` is built separately
 * from the router (`dist/auth/base.mjs:16` versus `:45`). A direct call
 * therefore runs no throttling at all, while Better Auth's own default — three
 * attempts per ten seconds on `/sign-in*` and `/sign-up*`
 * (`dist/api/rate-limiter/index.mjs:305-312`) — sits unused on the HTTP route
 * the forms no longer use. Going through the handler reuses that limiter, and
 * the router's origin check with it, instead of reimplementing either.
 *
 * The cost is forwarding the two halves of the request ourselves, below.
 */

/** The endpoints the account forms post to. */
export type AuthEndpoint = "/sign-in/email" | "/sign-up/email" | "/request-password-reset";

export type AuthCallResult =
  | {
      ok: true;
      /**
       * The id of the account this call just signed in or created, read out of
       * the handler's own response body.
       *
       * It is here because a Server Action cannot see the session it has just
       * minted: `headers()` returns the *incoming* request's headers, and the
       * new session cookie was written to the action's cookie store below. A
       * session read at the call site would therefore still describe the
       * signed-out visitor. This id comes from Better Auth's own verified
       * response — not from a request body — which is what makes it safe to
       * scope a write to.
       *
       * Null if the body ever stops carrying a user, in which case callers skip
       * whatever they would have done with it rather than guessing.
       */
      userId: string | null;
    }
  | { ok: false; status: number; code: string | null };

/**
 * Request headers passed through to the handler.
 *
 * `x-forwarded-for` matters most: it is the only header the limiter reads to
 * identify a client (`@better-auth/core/dist/utils/ip.mjs:210`). Without it
 * every caller shares one bucket per path — still throttled, but globally
 * rather than per client, which is what happens in local development where
 * nothing sets it.
 *
 * `origin` is forwarded verbatim so the router's origin check sees what the
 * browser actually sent, and `cookie` so an already-signed-in caller is
 * recognised.
 */
const FORWARDED_HEADERS = [
  "cookie",
  "origin",
  "referer",
  "user-agent",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
] as const;

/**
 * Better Auth's default `basePath`, which `auth.ts` does not override. It is
 * also where the catch-all handler is mounted, at
 * `src/app/api/auth/[...all]/route.ts`; the router normalises the path it
 * matches against this prefix, so the two have to agree.
 */
const BASE_PATH = "/api/auth";

export async function callAuthEndpoint(
  endpoint: AuthEndpoint,
  body: Record<string, unknown>,
): Promise<AuthCallResult> {
  const incoming = await headers();

  const requestHeaders = new Headers({ "content-type": "application/json" });
  for (const name of FORWARDED_HEADERS) {
    const value = incoming.get(name);
    if (value) requestHeaders.set(name, value);
  }

  // `env.appUrl` is also what `baseURL` and `trustedOrigins` are built from in
  // `auth.ts`, so the URL the handler parses and the origin it trusts cannot
  // disagree.
  const response = await auth.handler(
    new Request(new URL(`${BASE_PATH}${endpoint}`, env.appUrl), {
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify(body),
    }),
  );

  await forwardSetCookie(response);

  if (response.ok) return { ok: true, userId: await readUserId(response) };

  return { ok: false, status: response.status, code: await readErrorCode(response) };
}

/**
 * Copies the handler's `Set-Cookie` into the action's cookie store.
 *
 * The `nextCookies()` plugin normally does this, but it skips the router path
 * on purpose (`_flag === "router"`, `dist/integrations/next-js.mjs`): a Route
 * Handler returns the response itself, so Next forwards the header. A Server
 * Action does not return it, so the cookie has to be written here or the
 * session would be created in the database and never reach the browser.
 *
 * Parsed with Better Auth's own exported helpers rather than a hand-written
 * parser, so attributes — `HttpOnly`, `SameSite`, `Max-Age`, and whether
 * `Secure` is set — stay exactly what the library decided.
 */
async function forwardSetCookie(response: Response): Promise<void> {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) return;

  const store = await cookies();

  parseSetCookieHeader(setCookie).forEach((value, key) => {
    if (!key) return;
    store.set(key, value.value, toCookieOptions(value));
  });
}

/**
 * `user.id` from a successful sign-in or sign-up response
 * (`dist/api/routes/sign-in.mjs`, `sign-up.mjs`), or null if the body is not
 * the expected shape. Never throws: a parse failure must not turn a completed
 * sign-in into a failed one.
 */
async function readUserId(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();

    if (body && typeof body === "object" && "user" in body) {
      const { user } = body as { user?: { id?: unknown } | null };

      return typeof user?.id === "string" ? user.id : null;
    }
  } catch {
    // No body, or not JSON.
  }

  return null;
}

/**
 * The `code` Better Auth puts in an error body, or null when there is none —
 * a 429 carries only a message (`dist/api/rate-limiter/index.mjs:64-72`), and
 * a malformed body should not mask the status the caller branches on.
 */
async function readErrorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();

    if (body && typeof body === "object" && "code" in body) {
      const { code } = body as { code?: unknown };

      return typeof code === "string" ? code : null;
    }
  } catch {
    // No body, or not JSON.
  }

  return null;
}
