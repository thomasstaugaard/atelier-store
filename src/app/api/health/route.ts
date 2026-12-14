import { connection } from "next/server";
import { sql } from "drizzle-orm";

import { db } from "@/db";

/**
 * Connectivity probe. Confirms the app can reach Neon — useful right after
 * setting DATABASE_URL, and as a deploy smoke test later.
 *
 * The failure response says only that the database is unreachable. It used to
 * forward `error.message`, but this route is public and unauthenticated, and
 * `pg` writes its errors to be useful to an operator: `password authentication
 * failed for user "neondb_owner"`, `no pg_hba.conf entry for host ...`,
 * `database "atalier_store" does not exist`. That is the username, the host
 * and the database name handed to anyone who curls the endpoint while it is
 * broken. The detail is logged server-side instead, where it belongs.
 */
export async function GET() {
  // Opts this route out of prerendering, so it is never run at build time.
  // Under `cacheComponents` this replaces `export const dynamic`.
  await connection();

  try {
    const result = await db.execute(sql`select now() as now`);
    const now = (result.rows?.[0] as { now?: string } | undefined)?.now ?? null;

    return Response.json({ status: "ok", database: "connected", now });
  } catch (error) {
    console.error("[health] database check failed", error);

    return Response.json(
      { status: "error", database: "unreachable" },
      { status: 503 },
    );
  }
}
