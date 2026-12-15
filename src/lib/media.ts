import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { env } from "./env";
import { ACCEPTED_UPLOAD_TYPES, MAX_UPLOAD_BYTES } from "./validation/media";

/**
 * Product imagery on disk.
 *
 * Uploads are never trusted and never stored as sent. A file arrives, sharp
 * decodes it under a pixel ceiling, and what is written is a re-encoded WebP
 * under a generated UUID — so the stored bytes are sharp's output, the stored
 * name carries nothing the uploader chose, and a `.jpg` full of something else
 * fails at decode rather than being served back. Metadata (EXIF, colour
 * profiles, any appended payload) does not survive the round trip.
 *
 * Storage is a local directory, git-ignored, resolved once here. That is the
 * MVP: a deployment needs a persistent volume or object storage before this
 * survives a restart, which the handoff says plainly.
 *
 * No `server-only` import, for the reason `src/lib/admin.ts` gives: the policy
 * and its limits are worth testing without Next. Nothing client-side imports
 * it — the route handler, the mutation and the actions are its only callers.
 */

/** What sharp must actually find in the bytes. The declared type is a hint. */
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);

/**
 * Decode ceiling. A 5 MiB file can still be a 100-megapixel bomb: compression
 * is cheap and decompression is not, so the limit that matters is pixels.
 */
export const MAX_IMAGE_PIXELS = 24_000_000;

/** Longest edge kept. The gallery renders at well under this. */
export const MAX_IMAGE_DIMENSION = 2000;

/** Where the files live. One directory, overridable for a test or a volume. */
export function mediaDirectory(): string {
  return env.mediaDir || path.join(process.cwd(), ".uploads");
}

/** The public path a stored frame is served from. */
export function mediaUrl(filename: string): string {
  return `/media/${filename}`;
}

/**
 * A name this module generated, and nothing else.
 *
 * The route handler takes its filename from the URL, so this is the only thing
 * standing between a request and `../../.env`. An allowlist of exactly what
 * `randomUUID()` produces, not a traversal blocklist.
 */
export function isStoredImageName(name: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/.test(
    name,
  );
}

export type MediaFailure =
  /** Nothing was attached, or an empty file was. */
  | "missing"
  /** Over `MAX_UPLOAD_BYTES`, refused before a byte is decoded. */
  | "too-large"
  /** Not one of the three accepted types. */
  | "unsupported"
  /** Declared an image, but sharp could not decode it or it is too big. */
  | "unreadable"
  /** Decoded, but the file could not be written. */
  | "write-failed";

export type MediaResult =
  | { ok: true; filename: string; url: string }
  | { ok: false; reason: MediaFailure };

/**
 * Accepts an upload: checks it, normalises it to WebP and writes it.
 *
 * Cheap checks first — size, then declared type — so a 50 MiB file is refused
 * without being read into memory. The expensive check is last and is the real
 * one: sharp reports the format it found, and anything else is refused however
 * the request labelled it.
 *
 * Returns the stored name. The caller records it; a file written without a row
 * to point at it is an orphan, which is why the row is inserted straight after
 * and the file removed if that fails.
 */
export async function storeUpload(file: unknown): Promise<MediaResult> {
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, reason: "missing" };
  }

  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, reason: "too-large" };

  if (!(ACCEPTED_UPLOAD_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, reason: "unsupported" };
  }

  return storeImageBytes(Buffer.from(await file.arrayBuffer()));
}

/** The decode-and-write half, which is what a test can drive directly. */
export async function storeImageBytes(bytes: Buffer): Promise<MediaResult> {
  let webp: Buffer;

  try {
    // `animated: false` keeps a multi-frame WebP from being re-encoded whole;
    // `rotate()` bakes in EXIF orientation before the metadata is dropped.
    const image = sharp(bytes, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      animated: false,
    });
    const { format } = await image.metadata();

    if (!format || !ACCEPTED_FORMATS.has(format)) {
      return { ok: false, reason: "unreadable" };
    }

    webp = await image
      .rotate()
      .resize({
        width: MAX_IMAGE_DIMENSION,
        height: MAX_IMAGE_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    // A truncated file, a format sharp refuses, or the pixel ceiling.
    return { ok: false, reason: "unreadable" };
  }

  const filename = `${randomUUID()}.webp`;

  try {
    const directory = mediaDirectory();

    await mkdir(directory, { recursive: true });
    // `wx` fails rather than overwrites: a name collision must never replace a
    // frame another product is serving.
    // `turbopackIgnore`: the path is built at runtime, so without it the build
    // tries to trace this read/write and walks the whole project. Media paths
    // only exist on the running server.
    await writeFile(/* turbopackIgnore: true */ path.join(directory, filename), webp, {
      flag: "wx",
    });
  } catch (error) {
    console.error("[media] write failed", error);

    return { ok: false, reason: "write-failed" };
  }

  return { ok: true, filename, url: mediaUrl(filename) };
}

/** Best-effort cleanup when the row that would point at a file is not written. */
export async function discardStoredImage(filename: string): Promise<void> {
  if (!isStoredImageName(filename)) return;

  try {
    await unlink(
      /* turbopackIgnore: true */ path.join(
        /* turbopackIgnore: true */ mediaDirectory(),
        filename,
      ),
    );
  } catch {
    // An orphaned file is harmless; failing the request over it is not.
  }
}

/** The bytes behind a stored name, or null for anything else. */
export async function readStoredImage(name: string): Promise<Buffer | null> {
  if (!isStoredImageName(name)) return null;

  try {
    return await readFile(
      /* turbopackIgnore: true */ path.join(
        /* turbopackIgnore: true */ mediaDirectory(),
        name,
      ),
    );
  } catch {
    return null;
  }
}

/**
 * The gallery order with `coverId` first, everything else keeping its relative
 * place.
 *
 * Pure, because it is the part of "choose the cover" worth checking: positions
 * are a unique index, so the sequence the transaction writes has to be exactly
 * 0..n-1 with no gaps and no repeats.
 */
export function coverFirst(ids: string[], coverId: string): string[] {
  if (!ids.includes(coverId)) return ids;

  return [coverId, ...ids.filter((id) => id !== coverId)];
}
