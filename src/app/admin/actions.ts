"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";

import {
  createProduct,
  deleteProduct,
  updateProduct,
  type AdminWriteResult,
} from "@/db/mutations/admin";
import {
  addProductImage,
  setProductCover,
  type ImageWriteResult,
} from "@/db/mutations/product-images";
import { adminProduct } from "@/db/queries/admin";
import { PRODUCTS_TAG } from "@/db/queries/catalog";
import { requireAdminSession } from "@/lib/dal";
import {
  fieldError,
  formError,
  invalidInput,
  type FormState,
} from "@/lib/form-state";
import {
  discardStoredImage,
  storeUpload,
  type MediaFailure,
} from "@/lib/media";
import {
  createProductSchema,
  deleteProductSchema,
  editProductSchema,
} from "@/lib/validation/admin";
import {
  coverImageSchema,
  uploadImageSchema,
  MAX_UPLOAD_BYTES,
} from "@/lib/validation/media";

/**
 * The administrative Server Actions.
 *
 * Every one of them starts with `requireAdminSession()` — the uncached read,
 * not the page guard, since an action is not a render and has nothing to defer.
 * Not because the pages do not check — they do — but because an action is a
 * public endpoint: every export
 * of a `"use server"` module is reachable by POST, with or without the UI that
 * renders it, and the layout guard says nothing about that. The check is
 * against the live session, never against an id in the payload.
 *
 * Catalogue caches are invalidated with `updateTag` rather than
 * `revalidateTag`: this is an administrator looking at their own write, so
 * read-your-writes is the requirement and stale-while-revalidate is exactly
 * wrong. `PRODUCTS_TAG` covers the grids, the slug list that prerenders product
 * pages and the category index, which tags products as well; the per-product
 * entry is keyed on the slug, so a rename invalidates the old key too.
 *
 * Nothing here touches an order. `src/db/queries/admin.ts` exports reads only,
 * and the payment lifecycle in `docs/plans/ORD-01.md` is unchanged.
 */

function field(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/** Everything the product form sends, echoed back when a save is refused. */
const PRODUCT_FIELDS = [
  "name",
  "slug",
  "categoryId",
  "description",
  "price",
  "compareAtPrice",
  "badge",
  "colors",
  "details",
  "stock",
] as const;

function productValues(formData: FormData): Record<string, string> {
  return Object.fromEntries(
    PRODUCT_FIELDS.map((name) => [name, field(formData, name)]),
  );
}

/** Where a refusal belongs: under the input that caused it, where there is one. */
function refusal(
  result: Extract<AdminWriteResult, { ok: false }>,
  values: Record<string, string>,
): FormState {
  switch (result.reason) {
    case "duplicate-slug":
      return fieldError("slug", "That slug is already taken.", values);
    case "stale-stock":
      // The form comes back showing the stored figure, and remembering it, so
      // the next save is checked against what is really there.
      return fieldError(
        "stock",
        `Stock is now ${result.stock}, not what this form was showing. Check the figure and save again.`,
        {
          ...values,
          stock: String(result.stock),
          expectedStock: String(result.stock),
        },
      );
    case "unknown-category":
      return fieldError(
        "categoryId",
        "That category no longer exists.",
        values,
      );
    case "not-found":
      return formError("That piece no longer exists.", values);
    case "in-use":
      return formError(
        "This piece appears in a test order and cannot be deleted.",
        values,
      );
    case "rejected":
      return formError("The shop refused those values.", values);
  }
}

/** Refreshes the customer-facing catalogue after a write lands. */
function invalidateCatalog(slugs: (string | null)[]): void {
  updateTag(PRODUCTS_TAG);

  for (const slug of new Set(slugs.filter((slug) => slug !== null))) {
    updateTag(`product:${slug}`);
  }
}

export async function createProductAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdminSession();

  const values = productValues(formData);
  const parsed = createProductSchema.safeParse(values);

  if (!parsed.success) return invalidInput(parsed.error, values);

  const result = await createProduct(parsed.data);

  if (!result.ok) return refusal(result, values);

  invalidateCatalog([result.slug]);
  redirect(`/admin/products/${result.id}?notice=created`);
}

export async function updateProductAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdminSession();

  // `expectedStock` travels back with the echoed values: a save refused for an
  // unrelated reason must not quietly re-base the stock check on what was
  // typed into the stock box.
  const values = {
    ...productValues(formData),
    expectedStock: field(formData, "expectedStock"),
  };
  const parsed = editProductSchema.safeParse({
    ...values,
    id: field(formData, "id"),
  });

  if (!parsed.success) return invalidInput(parsed.error, values);

  const result = await updateProduct(parsed.data);

  if (!result.ok) return refusal(result, values);

  invalidateCatalog([result.slug, result.previousSlug]);
  redirect(`/admin/products/${result.id}?notice=saved`);
}

/**
 * Deletes a piece, once the slug has been retyped.
 *
 * The typed word is compared against the stored slug rather than against a
 * value the form carried, so a crafted POST cannot confirm itself: it has to
 * name the exact piece it is deleting.
 */
export async function deleteProductAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdminSession();

  const parsed = deleteProductSchema.safeParse({
    id: field(formData, "id"),
    confirm: field(formData, "confirm"),
  });

  if (!parsed.success) return invalidInput(parsed.error, {});

  const product = await adminProduct(parsed.data.id);

  if (!product) return formError("That piece no longer exists.");

  if (parsed.data.confirm.toLowerCase() !== product.slug) {
    return fieldError("confirm", `Type “${product.slug}” to confirm.`);
  }

  const result = await deleteProduct(parsed.data.id);

  if (!result.ok) return refusal(result, {});

  invalidateCatalog([result.slug]);
  redirect("/admin?notice=deleted");
}

/* -------------------------------------------------------------------------- *
 * Photography.
 *
 * The same shape as the writes above: authorise, parse, act, invalidate the
 * catalogue, redirect with a notice. A gallery frame is a file as well as a
 * row, so there is one extra ordering rule — the file is written first and the
 * row second, because a row pointing at a file that is not there renders as a
 * broken image, while a file with no row is an orphan nobody serves. If the row
 * fails, the file is removed again.
 * -------------------------------------------------------------------------- */

const UPLOAD_MESSAGES: Record<MediaFailure, string> = {
  missing: "Choose a JPEG, PNG or WebP file.",
  "too-large": `That file is over ${MAX_UPLOAD_BYTES / 1024 / 1024} MB. Export it smaller and try again.`,
  unsupported: "Upload a JPEG, PNG or WebP.",
  // Declared an image and is not one, or is larger than we will decode.
  unreadable: "That file could not be read as an image.",
  "write-failed": "The image could not be stored. Try again.",
};

function imageRefusal(
  result: Extract<ImageWriteResult, { ok: false }>,
): string {
  switch (result.reason) {
    case "not-found":
      return "That piece no longer exists.";
    case "image-not-found":
      return "That frame is not on this piece.";
    case "rejected":
      return "The gallery refused that change.";
  }
}

export async function uploadProductImageAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdminSession();

  // The alt text comes back on a refusal; a file input cannot be repopulated,
  // so the message has to say plainly that the file must be chosen again.
  const values = { alt: field(formData, "alt") };
  const parsed = uploadImageSchema.safeParse({
    productId: field(formData, "productId"),
    alt: values.alt,
  });

  if (!parsed.success) {
    const state = invalidInput(parsed.error, values);

    // The id is a hidden value with no input to sit under, so a bad one is
    // reported as a stale page rather than left as a message nothing renders.
    return state.fieldErrors.productId
      ? formError("Reload the page and try again.", values)
      : state;
  }

  const stored = await storeUpload(formData.get("file"));

  if (!stored.ok) {
    return fieldError("file", UPLOAD_MESSAGES[stored.reason], values);
  }

  const result = await addProductImage({
    productId: parsed.data.productId,
    url: stored.url,
    alt: parsed.data.alt,
  });

  if (!result.ok) {
    await discardStoredImage(stored.filename);

    return formError(imageRefusal(result), values);
  }

  invalidateCatalog([result.slug]);
  redirect(`/admin/products/${parsed.data.productId}?notice=image-added`);
}

/**
 * Chooses the cover — position 0, which is the frame every listing grid shows.
 *
 * Both ids are read from the payload and neither is trusted: the mutation
 * checks that the frame belongs to the product named here, under the lock that
 * serialises the renumbering.
 */
export async function setCoverImageAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdminSession();

  const parsed = coverImageSchema.safeParse({
    productId: field(formData, "productId"),
    imageId: field(formData, "imageId"),
  });

  // No visible input to hang this under: the ids are hidden values, so a
  // mangled one is a stale page rather than a typo.
  if (!parsed.success) return formError("Reload the page and try again.");

  const result = await setProductCover(parsed.data);

  if (!result.ok) return formError(imageRefusal(result));

  invalidateCatalog([result.slug]);
  redirect(`/admin/products/${parsed.data.productId}?notice=cover`);
}
