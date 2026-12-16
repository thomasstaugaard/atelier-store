import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db, schema } from "../db";
import { resetMailConfigured, sendResetPassword } from "./reset-mail";
import { env } from "./env";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "./validation/auth";

/**
 * Better Auth server instance.
 *
 * Email and password only. The tables it needs — `user`, `session`, `account`,
 * `verification`, and `rateLimit` for the throttle below — are generated into
 * `src/db/schema/auth.ts` and applied; regenerate with `pnpm auth:generate`
 * and migrate with `pnpm db:migrate` if this config grows a feature that
 * wants another table.
 *
 * Passwords are hashed with scrypt from `node:crypto`, on libuv's thread pool
 * so hashing does not block the event loop. That is the library default and
 * there is nothing to configure; hand-rolled hashing would only be a way to
 * get it wrong.
 *
 * Social providers, email verification and roles get enabled here as they are
 * needed. Verification is off, so
 * `user.emailVerified` stays false for everyone.
 */
export const auth = betterAuth({
  appName: "atalier-store",
  // Read directly from the environment so importing this module stays
  // side-effect free; Better Auth also falls back to these same variables.
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: env.appUrl,

  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),

  emailAndPassword: {
    enabled: true,
    sendResetPassword: resetMailConfigured() ? sendResetPassword : undefined,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    // Stated rather than inherited, because `src/lib/validation/auth.ts`
    // enforces the same two numbers. If they drift, the form reports a field
    // error the library would have accepted, or hands it input it rejects —
    // which arrives as a thrown APIError instead of a message under the input.
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
  },

  session: {
    // Seven days, refreshed once a day. Both are the library defaults, written
    // out so the lifetime of a session is readable here rather than implied.
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // Left off deliberately. A cookie cache would let Better Auth refresh the
    // session cookie during a read, and a Server Component cannot set cookies
    // — only the route handler at /api/auth/[...all] can. Session reads in
    // `src/lib/dal.ts` therefore hit the database and are cached by Next.
    cookieCache: { enabled: false },
  },

  rateLimit: {
    // Enabled in development too; the default is production-only, which means
    // the throttle is never exercised while the flow is being built.
    enabled: true,
    // Counters live in Postgres, in the generated `rate_limit` table.
    //
    // In-memory storage keeps a `Map` at module scope inside the Better Auth
    // package, which made the throttle narrower than it reads: it did not
    // survive a restart, did not span instances, and — because Next bundles
    // Route Handlers in a layer of their own, separate from the RSC and
    // Server Action graph — did not even span the two entry points of one
    // process. The forms (`src/app/(auth)/actions.ts` via
    // `src/lib/auth-request.ts`) and the route at `/api/auth/*` each counted
    // into their own copy, so the real ceiling on sign-in was three attempts
    // per surface rather than three in total. Storage outside the module
    // instance is what collapses them into one bucket. The cost is a database
    // round trip per request that reaches the Better Auth router.
    storage: "database",
    window: 10,
    max: 100,
  },

  trustedOrigins: [env.appUrl],

  // Keeps `setCookie` working from server actions. Must stay last.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
export type User = Session["user"];
