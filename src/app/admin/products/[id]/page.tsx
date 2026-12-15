import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  deleteProductAction,
  setCoverImageAction,
  updateProductAction,
  uploadProductImageAction,
} from "@/app/admin/actions";
import { AdminDeleteProduct } from "@/components/admin-delete-product";
import { AdminProductForm } from "@/components/admin-product-form";
import { AdminProductImages } from "@/components/admin-product-images";
import {
  adminCategories,
  adminProduct,
  adminProductImages,
} from "@/db/queries/admin";
import { requireAdminPage } from "@/lib/dal";

/** Blocking, for the reason `/admin` documents. */
export const instant = false;

export const metadata = { title: "Edit piece" };

/** What each write redirects back with. Same pattern as `/admin`. */
const NOTICES: Record<string, string> = {
  created: "Piece created.",
  saved: "Changes saved.",
  "image-added": "Frame added.",
  cover: "Cover updated.",
};

/** Cents to the dollars-and-cents string the form edits. Exact, not rounded. */
function toAmount(cents: number): string {
  return (cents / 100).toFixed(2);
}

export default async function EditProductPage({
  params,
  searchParams,
}: PageProps<"/admin/products/[id]">) {
  await requireAdminPage();

  const id = z.uuid().safeParse((await params).id);

  if (!id.success) notFound();

  // The gallery is read beside the row rather than after it: both are keyed on
  // the same id, so there is nothing to wait for.
  const [product, images, categories, { notice }] = await Promise.all([
    adminProduct(id.data),
    adminProductImages(id.data),
    adminCategories(),
    searchParams,
  ]);

  if (!product) notFound();

  return (
    <div className="mx-auto w-full max-w-2xl">
      <Link href="/admin" className="link-quiet text-body-sm">
        All products
      </Link>

      <h2 className="text-display-sm mt-6">{product.name}</h2>
      <p className="text-body-sm text-ink-subtle mt-2 mb-8">
        <Link href={`/products/${product.slug}`} className="link-quiet">
          /products/{product.slug}
        </Link>
      </p>

      {typeof notice === "string" && NOTICES[notice] ? (
        <p className="text-body-sm mb-6" role="status">
          {NOTICES[notice]}
        </p>
      ) : null}

      <AdminProductForm
        action={updateProductAction}
        categories={categories}
        // Straight from the stored row, so the stock the form remembers is the
        // stock the save is checked against.
        defaults={{
          name: product.name,
          slug: product.slug,
          categoryId: product.categoryId,
          description: product.description,
          price: toAmount(product.priceCents),
          compareAtPrice:
            product.compareAtPriceCents === null
              ? ""
              : toAmount(product.compareAtPriceCents),
          badge: product.badge ?? "",
          colors: product.colors.join("\n"),
          details: product.details.join("\n"),
          stock: String(product.stock),
        }}
        edit={{ id: product.id, expectedStock: product.stock }}
        submitLabel="Save changes"
      />

      <AdminProductImages
        productId={product.id}
        images={images}
        uploadAction={uploadProductImageAction}
        coverAction={setCoverImageAction}
      />

      <AdminDeleteProduct
        action={deleteProductAction}
        productId={product.id}
        slug={product.slug}
      />
    </div>
  );
}
