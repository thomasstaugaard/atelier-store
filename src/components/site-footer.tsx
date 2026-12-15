import { cacheLife } from "next/cache";
import Link from "next/link";

const columns = [
  {
    heading: "Shop",
    links: [
      { label: "Shop all", href: "/search" },
      { label: "New arrivals", href: "/new" },
      { label: "Shop by category", href: "/categories" },
    ],
  },
  {
    heading: "My selection",
    links: [
      { label: "Favorites", href: "/favorites" },
      { label: "Shopping bag", href: "/cart" },
    ],
  },
  {
    heading: "Account",
    links: [
      { label: "Account and orders", href: "/account" },
      { label: "Reset password", href: "/forgot-password" },
    ],
  },
];

/**
 * Under `cacheComponents`, reading the clock during a prerender is an error:
 * the HTML is reused, so a baked-in timestamp goes stale. The year is stable
 * enough to live in a `max` cache entry.
 * See node_modules/next/dist/docs/messages/blocking-prerender-current-time.md
 */
async function getCurrentYear(): Promise<number> {
  "use cache";
  cacheLife("max");
  return new Date().getFullYear();
}

export async function SiteFooter() {
  return (
    <footer className="border-line bg-paper-alt border-t">
      <div className="container-full section-sm">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <Link href="/" className="wordmark text-display-sm col-span-2 self-start no-underline md:col-span-1">
            Atalier
          </Link>
          {columns.map((column) => (
            <nav key={column.heading} aria-label={column.heading}>
              <h2 className="eyebrow">{column.heading}</h2>
              <ul className="mt-5 space-y-3">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="link-quiet text-body-sm">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="border-line text-body-sm text-ink-subtle mt-14 flex flex-col gap-3 border-t pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p>© {await getCurrentYear()} Atalier Store. Sample storefront.</p>
          <p className="text-caps">United States · English · USD</p>
        </div>
      </div>
    </footer>
  );
}
