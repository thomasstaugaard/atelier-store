/**
 * Server-side environment access. Import only from server code.
 *
 * Reads are lazy getters on purpose: importing this module never throws, so a
 * build or a lint run does not need production secrets. A missing variable
 * fails on first use, naming the variable.
 */
function required(name: string): string {
  const value = process.env[name];

  if (!value || value.trim() === "") {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Copy .env.example to .env.local and set it.`,
    );
  }

  return value;
}

export const env = {
  /** Pooled Neon connection, used by the app at runtime. */
  get databaseUrl() {
    return required("DATABASE_URL");
  },

  /** Direct Neon connection, used by drizzle-kit. Falls back to the pooled one. */
  get databaseUrlUnpooled() {
    return process.env.DATABASE_URL_UNPOOLED ?? required("DATABASE_URL");
  },

  get betterAuthSecret() {
    return required("BETTER_AUTH_SECRET");
  },

  get appUrl() {
    return (
      process.env.BETTER_AUTH_URL ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000"
    );
  },

  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
} as const;
