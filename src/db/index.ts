// NOTE: deliberately no `server-only` import here. The Better Auth CLI
// (`npm run auth:generate`) loads this module outside Next and cannot
// resolve it. Secrets cannot reach the browser regardless: Next only
// inlines NEXT_PUBLIC_* variables into client bundles.
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { env } from "../lib/env";
import * as schema from "./schema";

type Db = NodePgDatabase<typeof schema>;

let instance: Db | undefined;

/**
 * node-postgres over a TCP pool.
 *
 * Chosen over Neon's HTTP driver because it speaks the standard Postgres wire
 * protocol: the same code reaches a local Postgres in development and Neon in
 * production, and transactions work. The HTTP driver has neither — it only
 * talks to Neon, one fetch per query, no transactions.
 *
 * The trade is a connection pool, which a long-lived server wants and a
 * short-lived serverless function does not. If this is deployed to a
 * per-request runtime, either put Neon's pooled endpoint in DATABASE_URL or
 * move back to `drizzle-orm/neon-http`.
 */
function connect(): Db {
  if (!instance) {
    instance = drizzle({
      client: new Pool({ connectionString: env.databaseUrl }),
      schema,
      casing: "snake_case",
    });
  }

  return instance;
}

/**
 * Connecting is deferred to the first query rather than to module load, so that
 * `next build` and other tooling can import this file without DATABASE_URL set.
 * A missing variable then surfaces on the first real query, not at build time.
 */
export const db: Db = new Proxy({} as Db, {
  get(_target, property) {
    const connection = connect();
    const value = Reflect.get(connection, property, connection);

    return typeof value === "function" ? value.bind(connection) : value;
  },
});

export type Database = Db;
export { schema };
