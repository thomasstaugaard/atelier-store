"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

/**
 * Signing out deletes the `session` row, not just the cookie: the session is
 * server-side state, so revoking it ends every copy of that cookie at once.
 *
 * No session check first — signing out when already signed out is not an
 * error, and `redirect()` sends both cases to the same place.
 */
export async function logout() {
  await auth.api.signOut({ headers: await headers() });

  redirect("/");
}
