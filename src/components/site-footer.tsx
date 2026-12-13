import { cacheLife } from "next/cache";
import Link from "next/link";

const columns = [
  {
    heading: "Shop",
    links: [
      { label: "New arrivals", href: "/new" },
      { label: "Shop by category", href: "/categories" },
    ],
  },
  {
    heading: "Client services",
    links: [
      { label: "Contact us", href: "/help/contact" },
      { label: "Shipping", href: "/help/shipping" },
      { label: "Returns", href: "/help/returns" },
      { label: "Order tracking", href: "/account/orders" },
      { label: "Product care", href: "/help/care" },
    ],
  },
  {
    heading: "The house",
    links: [
      { label: "Our story", href: "/about" },
      { label: "Sustainability", href: "/sustainability" },
      { label: "Careers", href: "/careers" },
      { label: "Stores", href: "/stores" },
      { label: "Press", href: "/press" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Terms of sale", href: "/legal/terms" },
      { label: "Privacy policy", href: "/legal/privacy" },
      { label: "Cookie settings", href: "/legal/cookies" },
      { label: "Accessibility", href: "/legal/accessibility" },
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
        {/* Four link columns beside the newsletter only fit from `lg`; at `md`
            five tracks squeeze the headings onto two lines each. */}
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-3 md:gap-8 lg:grid-cols-[1.25fr_repeat(4,1fr)]">
          {/* Newsletter. Not wired to a backend yet — no action, no handler. */}
          <div className="max-w-measure">
            <h2 className="text-display-sm">Stay in touch</h2>
            <p className="text-body-sm text-ink-muted mt-3">
              Collection previews and atelier news. No more than twice a month.
            </p>

            <form className="mt-6 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="Email address"
                className="border-line focus-visible:border-ink text-body-sm min-h-12 flex-1 border bg-transparent px-4 outline-none"
              />
              <button type="submit" className="btn btn-primary">
                Sign up
              </button>
            </form>
          </div>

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
