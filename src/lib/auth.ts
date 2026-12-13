import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db, schema } from "../db";
import { env } from "./env";

/**
 * Better Auth server instance.
 *
 * This is wiring only: the adapter, the secret and the base URL. Providers,
 * email verification, roles and the rest get enabled here as they are needed.
 *
 * The tables this adapter expects do not exist yet — generate them with
 * `npm run auth:generate`, then `npm run db:migrate`.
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
  },

  // Keeps `setCookie` working from server actions. Must stay last.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
export type User = Session["user"];
