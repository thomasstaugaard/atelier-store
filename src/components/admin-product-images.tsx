"use client";

import Image from "next/image";
import { useActionState, useId } from "react";

import { initialFormState, type FormState } from "@/lib/form-state";
import {
  ACCEPTED_UPLOAD_TYPES,
  MAX_UPLOAD_BYTES,
} from "@/lib/validation/media";

/**
 * The gallery on the edit screen: what is stored, which frame is the cover,
 * and one upload form.
 *
 * Two actions, so two `useActionState` calls — the upload has fields to refuse
 * and messages to put under them, while choosing a cover has nothing to type.
 * The cover buttons share a single form and carry their id as the submit
 * button's own `name`/`value`, which keeps one form state for the whole row
 * instead of one per frame.
 *
 * Nothing here deletes. A frame can be added and reordered; removing one is
 * out of scope, so an upload is append-only and the existing gallery is
 * preserved by construction.
 */
export function AdminProductImages({
  productId,
  images,
  uploadAction,
  coverAction,
}: {
  productId: string;
  images: { id: string; url: string; alt: string; position: number }[];
  uploadAction: (state: FormState, formData: FormData) => Promise<FormState>;
  coverAction: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [uploadState, upload, uploading] = useActionState(
    uploadAction,
    initialFormState,
  );
  const [coverState, setCover, settingCover] = useActionState(
    coverAction,
    initialFormState,
  );
  const formId = useId();
  const fileErrors = uploadState.fieldErrors.file;
  const altErrors = uploadState.fieldErrors.alt;

  return (
    <section className="border-line mt-12 border-t pt-6">
      <h2 className="text-caps text-ink-muted">Photography</h2>

      {images.length === 0 ? (
        <p className="text-body-sm text-ink-muted mt-4">
          No frames yet. The first one uploaded becomes the cover.
        </p>
      ) : (
        <form action={setCover} className="mt-6">
          <input type="hidden" name="productId" value={productId} />

          {coverState.error ? (
            <p className="form-error mb-4" role="alert">
              {coverState.error}
            </p>
          ) : null}

          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {images.map((image) => (
              <li key={image.id}>
                <div className="aspect-product relative">
                  <Image
                    src={image.url}
                    alt={image.alt}
                    fill
                    sizes="(min-width: 40rem) 12rem, 45vw"
                    className="object-cover"
                  />
                </div>

                {image.position === 0 ? (
                  <p className="text-caps text-ink-muted mt-2">Cover</p>
                ) : (
                  <button
                    type="submit"
                    name="imageId"
                    value={image.id}
                    className="btn btn-outline btn-sm btn-block mt-2"
                    disabled={settingCover}
                  >
                    Make cover
                  </button>
                )}

                <p className="text-body-sm text-ink-subtle mt-2">{image.alt}</p>
              </li>
            ))}
          </ul>
        </form>
      )}

      <form action={upload} noValidate className="mt-8 flex flex-col gap-6">
        <input type="hidden" name="productId" value={productId} />

        {uploadState.error ? (
          <p className="form-error" role="alert">
            {uploadState.error}
          </p>
        ) : null}

        <div className="field">
          <label className="label" htmlFor={`${formId}-file`}>
            Add a frame
          </label>
          <input
            id={`${formId}-file`}
            className="input"
            name="file"
            type="file"
            accept={ACCEPTED_UPLOAD_TYPES.join(",")}
            aria-invalid={fileErrors ? true : undefined}
            aria-describedby={`${formId}-${fileErrors ? "file-error" : "file-hint"}`}
          />
          {fileErrors ? (
            <p id={`${formId}-file-error`} className="field-error">
              {fileErrors[0]}
            </p>
          ) : (
            <p id={`${formId}-file-hint`} className="field-hint">
              JPEG, PNG or WebP, up to {MAX_UPLOAD_BYTES / 1024 / 1024} MB.
              Stored as WebP.
            </p>
          )}
        </div>

        <div className="field">
          <label className="label" htmlFor={`${formId}-alt`}>
            Description
          </label>
          <input
            id={`${formId}-alt`}
            className="input"
            name="alt"
            type="text"
            aria-invalid={altErrors ? true : undefined}
            aria-describedby={`${formId}-${altErrors ? "alt-error" : "alt-hint"}`}
            // Kept on a refusal: a file input cannot be repopulated, but what
            // was typed about the garment can be.
            defaultValue={uploadState.values.alt ?? ""}
          />
          {altErrors ? (
            <p id={`${formId}-alt-error`} className="field-error">
              {altErrors[0]}
            </p>
          ) : (
            <p id={`${formId}-alt-hint`} className="field-hint">
              Describes the garment, not the photograph. Read out in place of
              the image.
            </p>
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={uploading}
        >
          {uploading ? "Uploading…" : "Upload frame"}
        </button>
      </form>
    </section>
  );
}
