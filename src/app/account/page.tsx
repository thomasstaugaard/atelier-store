import type { Metadata } from "next";
import Link from "next/link";

import { orderHistory } from "@/db/orders";
import { exactPrice } from "@/lib/order";
import { requireSession } from "@/lib/dal";

import { logout } from "./actions";

export const metadata: Metadata = {
  title: "Account",
  description: "Your Atalier account.",
};

/**
 * The one protected page.
 *
 * Blocking, not instant — and deliberately not the streaming pattern the
 * framework's own authentication guide recommends.
 *
 * Streaming the session behind `<Suspense>` keeps the shell instant, but the
 * response status is committed the moment the shell starts streaming. The
 * redirect for a signed-out visitor then ships inside the RSC payload
 * (`NEXT_REDIRECT;replace;/login;307`) rather than as a status, so `curl`, a
 * crawler, or a browser with JavaScript disabled receives 200 and a skeleton
 * that never resolves. For a page whose entire purpose is to be protected,
 * that is the wrong trade, and it is the same one `/products/[slug]` and
 * `/[category]` resolved the same way: a correct status matters more than
 * shaving the navigation.
 *
 * So: `instant = false` is what makes the navigation block — without it the
 * shell goes out first and the redirect ships in the payload, measured — and
 * `requireSession()` reads the session uncached, above any boundary, so the
 * status is still open when the redirect throws. That top-level request read
 * is enough for Next to classify the route dynamic (`ƒ` in the build output);
 * `await connection()` is not needed, and nothing here is worth prerendering
 * anyway — the shell would be a heading and three grey rows.
 *
 * `getCurrentUser()` is deliberately not used: its `use cache: private` scope
 * only resolves during a render pass, and the private cache earns its keep in
 * the header, which renders on every route.
 */
export const instant = false;

export default async function AccountPage() {
  const { user } = await requireSession();

  const history = await orderHistory(user.id);
  const memberSince = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "long",
  }).format(user.createdAt);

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

      <header className="mb-10">
        <p className="eyebrow">Account</p>
        <h1 className="text-display-md mt-3">Your details</h1>
      </header>

      <dl className="border-line border-t">
        <Row label="Name" value={user.name} />
        <Row label="Email" value={user.email} />
        <Row label="Member since" value={memberSince} />
      </dl>

      <section className="mt-10">
        <h2 className="text-display-sm mb-4">Test orders</h2>
        {history.length === 0 && <p className="text-ink-muted">No orders yet.</p>}
        {history.map(order => (
          <Link key={order.id} href={`/account/orders/${order.id}`}
            className="border-line flex flex-wrap justify-between gap-3 border-b py-4">
            <span>#{order.id.slice(0, 8).toUpperCase()} · {order.status}</span>
            <span className="price">{exactPrice(order.totalCents)}</span>
          </Link>
        ))}
      </section>
      <form action={logout} className="mt-10">
        <button type="submit" className="btn btn-outline btn-block">
          Sign out
        </button>
      </form>
    </div>
  );
}

/**
 * A hairline-separated label/value pair — the detail list the product page
 * already uses, which is this system's way of presenting flat facts.
 */
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-line flex flex-wrap items-baseline justify-between gap-2 border-b py-4">
      <dt className="text-caps text-ink-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
