import type { Metadata } from "next";
import Link from "next/link";

/**
 * The shell around `/admin`: a heading and the two sections.
 *
 * No guard here, on purpose. A layout is not a security boundary — it renders
 * once for a subtree, says nothing about a Server Action, and under
 * `cacheComponents` its position relative to a page's own request reads is not
 * something to lean on. Authorisation is `requireAdminPage()` in every page and
 * `requireAdminSession()` in every action, so this file holds nothing a
 * signed-out visitor could not see: no data, no session read, only navigation.
 */
export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · Atalier Store" },
  // Never in an index, even if the route were somehow reachable.
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="container-content section-sm">
      <header className="border-line mb-10 border-b pb-6">
        <p className="eyebrow">Atalier</p>
        <h1 className="text-display-md mt-3">Store administration</h1>
        <nav aria-label="Admin" className="mt-6 flex flex-wrap gap-6">
          <Link href="/admin" className="link-quiet text-caps">
            Products
          </Link>
          <Link href="/admin/orders" className="link-quiet text-caps">
            Orders
          </Link>
          <Link href="/" className="link-quiet text-caps">
            Storefront
          </Link>
        </nav>
      </header>
      {children}
    </div>
  );
}
