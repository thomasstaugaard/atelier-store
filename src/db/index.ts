// NOTE: deliberately no `server-only` import here. The Better Auth CLI
// (`npm run auth:generate`) loads this module outside Next and cannot
// resolve it. Secrets cannot reach the browser regardless: Next only
// inlines NEXT_PUBLIC_* variables into client bundles.
import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import { env } from "../lib/env";
import * as schema from "./schema";

type Db = NeonHttpDatabase<typeof schema>;

let instance: Db | undefined;

/**
 * Neon's HTTP driver: one fetch per query, no pool to manage, which is what
 * serverless runtimes want. If you later need transactions or LISTEN/NOTIFY,
 * swap to `drizzle-orm/neon-serverless` (WebSocket) or `drizzle-orm/node-postgres`.
 */
function connect(): Db {
  if (!instance) {
    instance = drizzle({
      client: neon(env.databaseUrl),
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
