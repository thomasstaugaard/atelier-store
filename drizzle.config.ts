import { config as loadEnv } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Next reads `.env.local`; bare `dotenv/config` reads only `.env`. Since the
// setup instructions say to put credentials in `.env.local`, drizzle-kit has
// to be told. Loaded first so it wins — dotenv never overwrites a value that
// is already set, including one exported in the shell.
loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url: connectionString },
  strict: true,
  verbose: true,
});
