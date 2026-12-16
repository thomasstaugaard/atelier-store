import Link from "next/link";

import { adminConfigured } from "@/lib/admin";
import { adminProducts } from "@/db/queries/admin";
import { requireAdminPage } from "@/lib/dal";
import { exactPrice } from "@/lib/order";
import { stockLabel } from "@/lib/product";

/**
 * The catalogue, as the shop sees it.
 *
 * Blocking, not instant, for the reason `/account` documents: the response
 * status is committed once the shell starts streaming, so a streamed guard
 * would ship its redirect inside the RSC payload and answer 200 to anything
 * without JavaScript. A protected page is worth a blocking navigation.
 *
 * Every figure is read uncached (`src/db/queries/admin.ts`) — an administrator
 * is looking at what they just saved, and the stock shown here is what the next
 * edit is checked against.
 */
export const instant = false;

export const metadata = { title: "Products" };

const NOTICES: Record<string, string> = {
  created: "Piece created.",
  saved: "Changes saved.",
  deleted: "Piece deleted.",
};

export default async function AdminProductsPage({
  searchParams,
}: PageProps<"/admin">) {
  await requireAdminPage();

  const [products, { notice }] = await Promise.all([
    adminProducts(),
    searchParams,
  ]);
  const message = typeof notice === "string" ? NOTICES[notice] : undefined;

  return (
    <div>
      {message ? (
        <p className="text-body-sm mb-6" role="status">
          {message}
        </p>
      ) : null}

      {/* Reachable only by the one configured id, so a storefront without the
          variable set has no administrator at all. Said plainly here because
          this page is the only place that could explain it. */}
      {adminConfigured() ? null : (
        <p className="form-error mb-6" role="alert">
          No ADMIN_USER_ID is configured.
        </p>
      )}

      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="text-display-sm">
          {products.length} {products.length === 1 ? "piece" : "pieces"}
        </h2>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm">
          New piece
        </Link>
      </div>

      {products.length === 0 ? (
        <p className="text-ink-muted">
          Nothing in the catalogue yet. Create the first piece.
        </p>
      ) : (
        <ul className="border-line border-t">
          {products.map((product) => (
            <li key={product.id} className="border-line border-b">
              <Link
                href={`/admin/products/${product.id}`}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 py-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block">{product.name}</span>
                  <span className="text-body-sm text-ink-subtle block">
                    {product.categoryName} · /{product.slug} ·{" "}
                    {product.imageCount}{" "}
                    {product.imageCount === 1 ? "image" : "images"}
                  </span>
                </span>
                <span className="text-body-sm text-ink-muted">
                  {product.stock} available · {stockLabel(product)}
                </span>
                <span className="price">{exactPrice(product.priceCents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
