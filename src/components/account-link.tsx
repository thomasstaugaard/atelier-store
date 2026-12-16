import Link from "next/link";

import { logout } from "@/app/account/actions";
import { getOptionalUser } from "@/lib/dal";

/**
 * The header's account control, in whichever of its two states applies.
 *
 * A Server Component, so the session never has to reach the browser to decide
 * what to draw. It reads the request, which under `cacheComponents` means it
 * cannot be part of the prerendered shell — the root layout therefore renders
 * it inside `<Suspense>`, and the storefront's static HTML is unaffected.
 *
 * Two variants rather than one node reused twice: the top bar wants small
 * ghost buttons on a row, the drawer wants full-width ones in a column.
 */
export async function AccountLink({
  variant = "bar",
}: {
  variant?: "bar" | "drawer";
}) {
  const user = await getOptionalUser();

  const bar = variant === "bar";
  const className = bar
    ? "btn btn-ghost btn-sm hidden sm:inline-flex"
    : "btn btn-outline btn-block";

  if (!user) {
    return (
      <Link href="/login" className={className}>
        Sign in
      </Link>
    );
  }

  return (
    <>
      <Link href="/account" className={className}>
        Account
      </Link>
      {/* A form, not a link: signing out deletes a row, and a GET that mutates
          would be followed by every prefetcher and link scanner.

          Held back to `md` in the bar, a breakpoint later than the account
          link beside it. Two ghost buttons plus the bag crowd the centred
          wordmark on a small tablet, and sign-out is the one that can be
          spared: the drawer carries it below `md`, and `/account` has its
          own. */}
      <form action={logout} className={bar ? "hidden md:block" : undefined}>
        <button
          type="submit"
          className={bar ? "btn btn-ghost btn-sm" : className}
        >
          Sign out
        </button>
      </form>
    </>
  );
}

/**
 * Width-matched placeholder for the streaming boundary. Without it the header
 * reflows when the session resolves — the one place a layout shift would be
 * most visible, since it sits above everything else on the page.
 */
export function AccountLinkFallback({
  variant = "bar",
}: {
  variant?: "bar" | "drawer";
}) {
  return (
    <span
      aria-hidden
      className={
        variant === "bar"
          ? "btn btn-ghost btn-sm hidden opacity-0 sm:inline-flex"
          : "btn btn-outline btn-block opacity-0"
      }
    >
      Account
    </span>
  );
}
