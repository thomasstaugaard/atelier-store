import Link from "next/link";

import { createProductAction } from "@/app/admin/actions";
import {
  AdminProductForm,
  emptyProductFormValues,
} from "@/components/admin-product-form";
import { adminCategories } from "@/db/queries/admin";
import { requireAdminPage } from "@/lib/dal";

/** Blocking, for the reason `/admin` documents. */
export const instant = false;

export const metadata = { title: "New piece" };

export default async function NewProductPage() {
  await requireAdminPage();

  const categories = await adminCategories();

  return (
    <div className="mx-auto w-full max-w-2xl">
      <Link href="/admin" className="link-quiet text-body-sm">
        All products
      </Link>

      <h2 className="text-display-sm mt-6 mb-8">New piece</h2>

      {categories.length === 0 ? (
        <p className="form-error" role="alert">
          There are no categories to put a piece in. Seed the catalogue first.
        </p>
      ) : (
        <AdminProductForm
          action={createProductAction}
          categories={categories}
          defaults={emptyProductFormValues}
          submitLabel="Create piece"
        />
      )}

      <p className="text-body-sm text-ink-muted mt-6">
        A new piece has no photography. Create it first, then upload frames and
        choose a cover on its edit screen.
      </p>
    </div>
  );
}
