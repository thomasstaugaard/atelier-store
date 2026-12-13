import { connection } from "next/server";
import { sql } from "drizzle-orm";

import { db } from "@/db";

/**
 * Connectivity probe. Confirms the app can reach Neon — useful right after
 * setting DATABASE_URL, and as a deploy smoke test later.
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
      {
        status: "error",
        database: "unreachable",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 503 },
    );
  }
}
