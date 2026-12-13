"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Browser-side Better Auth client. Same-origin by default; the explicit
 * baseURL keeps it correct when the app is served from a different host.
 */
export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL,
});

export const { signIn, signUp, signOut, useSession, getSession } = authClient;
