import Link from "next/link";

/**
 * Shared frame for `/login` and `/register`.
 *
 * A route group, so the folder name never reaches the URL. The column is
 * `container-prose` (34rem) rather than `container-narrow` (48rem): a single
 * stack of full-width inputs stops being readable long before 768px, and the
 * measure token is the one the system already has for that width.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-prose section-sm">
      <nav aria-label="Breadcrumb" className="mb-10">
        <ol className="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="link-quiet">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page">Account</li>
        </ol>
      </nav>

      {children}
    </div>
  );
}
