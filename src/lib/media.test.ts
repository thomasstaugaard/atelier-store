// @vitest-environment node
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";
import { afterAll, beforeAll, expect, test } from "vitest";

import {
  coverFirst,
  isStoredImageName,
  mediaDirectory,
  storeImageBytes,
  storeUpload,
} from "./media";

/**
 * Storage, not validation: these cases write real files, so they run against a
 * temporary directory handed to the module through `MEDIA_DIR`.
 *
 * The point of the valid cases is the normalisation — whatever goes in, a WebP
 * under a generated name comes out — and the point of the invalid ones is that
 * a file is judged by what sharp finds in it, not by what it claims to be.
 */

const previous = process.env.MEDIA_DIR;
let directory: string;

beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "atalier-media-"));
  process.env.MEDIA_DIR = directory;
});

afterAll(() => {
  // The files are left behind in the OS temp directory rather than removed:
  // nothing in the repository is touched, and a failed run stays inspectable.
  process.env.MEDIA_DIR = previous;
});

/** A real PNG, so sharp has something it can actually decode. */
async function png(width = 40, height = 60): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 200, g: 190, b: 180 },
    },
  })
    .png()
    .toBuffer();
}

test("a PNG is stored as WebP under a generated name", async () => {
  const result = await storeImageBytes(await png());

  expect(result.ok).toBe(true);
  if (!result.ok) return;

  expect(mediaDirectory()).toBe(directory);
  expect(isStoredImageName(result.filename)).toBe(true);
  expect(result.url).toBe(`/media/${result.filename}`);

  const written = await readFile(path.join(directory, result.filename));

  // The stored bytes are sharp's output, not the upload: a PNG goes in and the
  // file on disk is a WebP, so nothing appended to the original survives.
  expect((await sharp(written).metadata()).format).toBe("webp");

  // Two uploads of identical bytes are two files; neither overwrites the other.
  const second = await storeImageBytes(await png());

  expect(second.ok && second.filename).not.toBe(result.filename);
  expect((await readdir(directory)).length).toBeGreaterThanOrEqual(2);
});

test("anything sharp cannot decode is refused, however it is labelled", async () => {
  // Declared image/png, and is not one. The browser's type is only a hint.
  const lying = new File([Buffer.from("#!/bin/sh\necho not an image\n")], "x.png", {
    type: "image/png",
  });

  expect(await storeUpload(lying)).toEqual({ ok: false, reason: "unreadable" });

  // A truncated real image fails the same way.
  const truncated = (await png()).subarray(0, 40);

  expect(await storeImageBytes(truncated)).toEqual({
    ok: false,
    reason: "unreadable",
  });
});

test("size and type are refused before a byte is decoded", async () => {
  const bytes = await png();

  expect(
    await storeUpload(
      new File([new Uint8Array(bytes)], "x.gif", { type: "image/gif" }),
    ),
  ).toEqual({ ok: false, reason: "unsupported" });

  expect(
    await storeUpload(
      // 5 MiB + 1, so the ceiling itself is what refuses it.
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], "x.png", {
        type: "image/png",
      }),
    ),
  ).toEqual({ ok: false, reason: "too-large" });

  expect(
    await storeUpload(new File([], "x.png", { type: "image/png" })),
  ).toEqual({ ok: false, reason: "missing" });
  expect(await storeUpload(null)).toEqual({ ok: false, reason: "missing" });
});

test("only a name this module generated resolves to a path", () => {
  expect(isStoredImageName("0f8e6d2c-4b1a-4c3d-9e7f-1a2b3c4d5e6f.webp")).toBe(
    true,
  );

  for (const name of [
    "../../.env",
    "../0f8e6d2c-4b1a-4c3d-9e7f-1a2b3c4d5e6f.webp",
    "0f8e6d2c-4b1a-4c3d-9e7f-1a2b3c4d5e6f.webp/../../.env",
    "0f8e6d2c-4b1a-4c3d-9e7f-1a2b3c4d5e6f.png",
    "0F8E6D2C-4B1A-4C3D-9E7F-1A2B3C4D5E6F.webp",
    "not-a-uuid.webp",
    "",
  ]) {
    expect(isStoredImageName(name)).toBe(false);
  }
});

test("choosing a cover keeps every other frame in order", () => {
  expect(coverFirst(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
  expect(coverFirst(["a", "b", "c"], "a")).toEqual(["a", "b", "c"]);
  // An id that is not in the gallery changes nothing, so the renumbering the
  // transaction writes is still 0..n-1 over exactly the rows it read.
  expect(coverFirst(["a", "b"], "z")).toEqual(["a", "b"]);
});
