import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth, type Session } from "./auth";

/**
 * Data access layer for the session.
 *
 * Every read of "who is signed in" goes through this file. Centralising it is
 * what makes the rules below checkable in one place rather than re-argued at
 * each call site.
 *
 * Three entry points, because `cacheComponents` splits the problem and because
 * being signed out is an error for some callers and routine for others:
 *
 *   Rendering  `getOptionalUser` / `getCurrentUser`, wrapped in
 *              `use cache: private`. The scope reads `headers()` directly and
 *              keeps the result in the browser only, never on the server, so
 *              an authenticated route still prefetches. It only exists during
 *              a render pass.
 *   Mutating   `requireSession`, uncached. A Server Action is not a render, so
 *              it cannot read a private cache — and should not: an action
 *              authorises itself against the live session rather than trusting
 *              whatever the page was rendered with. Redirects a signed-out
 *              caller.
 *   Optional   `getSessionUserId`, uncached and non-redirecting, for an action
 *              that must serve guests as well as members.
 *
 * `import "server-only"` is safe here, unlike in `src/db/index.ts`: nothing
 * outside Next loads this module, so no CLI has to resolve it.
 */

/**
 * What a page is allowed to know about the signed-in user.
 *
 * A narrow shape rather than the session row: this is the value that reaches
 * Client Components, and `session.token` has no business anywhere near them.
 */
export type AccountUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
};

function toAccountUser(user: Session["user"]): AccountUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
  };
}

/**
 * The signed-in user, or null. For UI that renders both states — the header,
 * which offers "Sign in" rather than redirecting.
 *
 * Must be called inside a `<Suspense>` boundary: it reads the request, which
 * cannot be part of the prerendered shell.
 */
export async function getOptionalUser(): Promise<AccountUser | null> {
  "use cache: private";

  const session = await auth.api.getSession({ headers: await headers() });

  return session ? toAccountUser(session.user) : null;
}

/**
 * The signed-in user, or a redirect to the sign-in page. For protected pages.
 *
 * `redirect()` throws rather than returning, so the redirect is never what
 * gets cached — only a resolved user is.
 */
export async function getCurrentUser(): Promise<AccountUser> {
  const user = await getOptionalUser();

  if (!user) redirect("/login");

  return user;
}

/**
 * The signed-in user's id, or null. Uncached, and never redirects.
 *
 * The session interface for callers where being signed out is an ordinary
 * case rather than an error — a shopping bag, for instance, which a guest is
 * allowed to own. `requireSession` would redirect them away from the page they
 * are shopping on, and `getOptionalUser` only resolves during a render pass,
 * so neither fits a Server Action that has to handle both kinds of visitor.
 *
 * Returns the id alone: the narrowest fact a caller needs to decide whose rows
 * it is touching. Resolve it inside every action rather than accepting an id
 * from the client, which is input and not identity.
 */
export async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });

  return session?.user.id ?? null;
}

/**
 * The live session, read fresh. For Server Actions and Route Handlers.
 *
 * Returns the session as well as the user because an action that writes
 * usually wants `session.userId` to scope the write.
 */
export async function requireSession(): Promise<Session> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) redirect("/login");

  return session;
}
