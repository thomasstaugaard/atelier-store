import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

/**
 * Catch-all for every Better Auth endpoint:
 * /api/auth/sign-in, /api/auth/sign-up, /api/auth/session, ...
 */
export const { GET, POST } = toNextJsHandler(auth.handler);
