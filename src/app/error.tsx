"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Error boundary for everything under the root layout: every page, including
 * the catalogue pages, the auth forms and `/account`.
 *
 * It does NOT catch a throw in the root layout itself — `error.tsx` wraps the
 * page and nested layouts, not the layout beside it. That matters here because
 * the root layout awaits `getCategories()`, so a database outage throws above
 * this boundary; `global-error.tsx` is what answers for that.
 *
 * What reaches this boundary is a page-level failure: `getProductBySlug` on a
 * cache miss while Postgres is unreachable, say. The header and footer stay,
 * so the shop is still navigable while one page is broken.
 *
 * `retry` rather than `reset` — in Next 16 `retry()` re-fetches and re-renders
 * the boundary's children, which is the right verb for a failure that is
 * usually a connection blip. `reset()` only clears the error state without
 * re-fetching, and would put the same broken render back on screen.
 */
export default function ErrorBoundary({
  error,
  retry,
}: {
  // `unknown`, not `Error`: a value thrown in a Client Component arrives
  // as-is and need not be an Error at all, so it is narrowed before use.
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    // The server has already logged the original. This records the client's
    // view of it — in production that is a generic message plus the digest,
    // which is the only handle that ties the two together.
    console.error("[error-boundary]", error);
  }, [error]);

  // Never rendered to the visitor as prose: on a Server Component error the
  // message is replaced by a generic one in production precisely so details do
  // not leak, and in development it is the raw throw. The digest is the safe
  // half — a hash, with nothing in it to leak — and quoting it lets support
  // find the matching server log.
  const digest =
    error instanceof Error && "digest" in error
      ? String((error as Error & { digest?: unknown }).digest ?? "")
      : "";

  return (
    <div className="container-prose section-lg">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="text-display-lg mt-3">This page did not load</h1>
      <p className="text-body-lg text-ink-muted mt-6">
        The fault is ours, not yours. Trying again often resolves it; if it does
        not, the rest of the shop is still open.
      </p>

      <div className="mt-9 flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className="btn btn-primary">
          Try again
        </button>
        <Link href="/" className="btn btn-outline">
          Return home
        </Link>
      </div>

      {digest ? (
        <p className="text-body-sm text-ink-subtle mt-10">
          Quote reference <code>{digest}</code> if you contact a client advisor.
        </p>
      ) : null}
    </div>
  );
}
