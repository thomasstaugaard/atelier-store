"use client";

import { useActionState, useId } from "react";

import { initialFormState, type FormState } from "@/lib/form-state";

/**
 * The product form, for both creating and editing.
 *
 * One component for both, driven by a field descriptor exactly as `AuthForm`
 * is: they differ only in what the fields start as and in the two hidden values
 * an edit carries. The action is passed in rather than imported, so this file
 * holds no reference to a `"use server"` module's siblings.
 *
 * Money is typed in dollars and cents and parsed to integer cents on the
 * server (`src/lib/validation/admin.ts`). Lists are one entry per line. Images
 * are not part of this form: the gallery is `AdminProductImages`, with its own
 * actions, so a save here leaves `product_images` untouched along with
 * `createdAt` and every order line pointing at the piece.
 */

export type ProductFormValues = {
  name: string;
  slug: string;
  categoryId: string;
  description: string;
  price: string;
  compareAtPrice: string;
  badge: string;
  colors: string;
  details: string;
  stock: string;
};

export const emptyProductFormValues: ProductFormValues = {
  name: "",
  slug: "",
  categoryId: "",
  description: "",
  price: "",
  compareAtPrice: "",
  badge: "",
  colors: "",
  details: "",
  stock: "0",
};

type FieldSpec = {
  name: keyof ProductFormValues;
  label: string;
  control: "text" | "textarea" | "category";
  /** Rendered under the input, until an error replaces it. */
  hint?: string;
  inputMode?: "decimal" | "numeric";
  rows?: number;
};

const FIELDS: FieldSpec[] = [
  { name: "name", label: "Name", control: "text" },
  {
    name: "slug",
    label: "Slug",
    control: "text",
    hint: "The URL segment: /products/your-slug",
  },
  { name: "categoryId", label: "Category", control: "category" },
  { name: "description", label: "Description", control: "textarea", rows: 4 },
  {
    name: "price",
    label: "Price",
    control: "text",
    inputMode: "decimal",
    hint: "US dollars, e.g. 129.95",
  },
  {
    name: "compareAtPrice",
    label: "Was-price",
    control: "text",
    inputMode: "decimal",
    hint: "Optional, and above the price",
  },
  {
    name: "stock",
    label: "Stock",
    control: "text",
    inputMode: "numeric",
    // `products.stock` is what is left to sell: a pending order has already
    // subtracted its units (`reserveOrder` in `src/db/orders.ts`) and an
    // expiry adds them back. Saying "on hand" invited double-counting a
    // reservation by hand.
    hint: "Units available to sell. Pending orders are already deducted.",
  },
  {
    name: "badge",
    label: "Badge",
    control: "text",
    hint: "Optional, e.g. Last pieces",
  },
  { name: "colors", label: "Colours", control: "textarea", rows: 3, hint: "One per line" },
  {
    name: "details",
    label: "Details",
    control: "textarea",
    rows: 4,
    hint: "One per line: composition, origin, care",
  },
];

/** Declared at module scope: a component defined during render loses its state. */
function ProductField({
  spec,
  formId,
  value,
  errors,
  categories,
}: {
  spec: FieldSpec;
  formId: string;
  value: string;
  errors: string[] | undefined;
  categories: { id: string; name: string }[];
}) {
  const id = `${formId}-${spec.name}`;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const shared = {
    id,
    name: spec.name,
    className: "input",
    // Not `required`: the browser's bubble would pre-empt the server's message.
    "aria-invalid": errors ? true : undefined,
    "aria-describedby": errors ? errorId : spec.hint ? hintId : undefined,
    // React empties an uncontrolled form once its action settles, so a refused
    // save would wipe what was typed. The action sends the values back.
    defaultValue: value,
  };

  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {spec.label}
      </label>

      {spec.control === "textarea" ? (
        <textarea {...shared} rows={spec.rows ?? 3} />
      ) : spec.control === "category" ? (
        <select {...shared}>
          <option value="">Choose a category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      ) : (
        <input {...shared} type="text" inputMode={spec.inputMode} />
      )}

      {errors ? (
        <p id={errorId} className="field-error">
          {errors[0]}
        </p>
      ) : spec.hint ? (
        <p id={hintId} className="field-hint">
          {spec.hint}
        </p>
      ) : null}
    </div>
  );
}

export function AdminProductForm({
  action,
  categories,
  defaults,
  edit,
  submitLabel,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  categories: { id: string; name: string }[];
  defaults: ProductFormValues;
  /**
   * Set when editing: the product id, and the stock the form was rendered
   * with. The server refuses the save if the stored stock has moved since.
   */
  edit?: { id: string; expectedStock: number };
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  // Namespaced, so two forms on one page could not collide on `slug-error`.
  const formId = useId();

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      {edit ? (
        <>
          <input type="hidden" name="id" value={edit.id} />
          {/* Not the stock box: a save refused for an unrelated reason must
              not re-base the stale-stock check on what was typed. */}
          <input
            type="hidden"
            name="expectedStock"
            value={state.values.expectedStock ?? String(edit.expectedStock)}
          />
        </>
      ) : null}

      {/* Announced when it appears, since submitting moves focus nowhere. */}
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}

      {FIELDS.map((spec) => (
        <ProductField
          key={spec.name}
          spec={spec}
          formId={formId}
          categories={categories}
          // A refused submission comes back with what was typed; a fresh
          // render starts from the stored row.
          value={state.values[spec.name] ?? defaults[spec.name]}
          errors={state.fieldErrors[spec.name]}
        />
      ))}

      <button
        type="submit"
        className="btn btn-primary btn-block"
        disabled={pending}
      >
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
