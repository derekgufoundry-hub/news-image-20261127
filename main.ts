// news-image-20261127: one picture summing up Friday 27 November 2026.
//
// The picture itself is kept in this repository as base64 text (image.b64).
// This program turns that text back into the PNG file and puts it where the
// competition collects entries. It never touches the network, and the bytes
// it writes are exactly the bytes stored, so two runs always agree.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;
const EXPECTED_BYTES = 470805;

const here = dirname(fileURLToPath(import.meta.url));
const storedTextPath = join(here, "image.b64");

function fail(message) {
  console.error(`news-image-20261127: ${message}`);
  process.exit(1);
}

function decodeStoredPicture(text) {
  const compact = text.replace(/\s+/g, "");
  if (compact.length === 0) fail("image.b64 holds no base64 text");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) fail("image.b64 is not clean base64");
  const picture = Buffer.from(compact, "base64");
  if (picture.length === 0) fail("image.b64 decoded to zero bytes");
  return picture;
}

function inspectPng(picture) {
  if (!picture.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) {
    fail("decoded bytes do not start with the PNG signature");
  }
  const width = picture.readUInt32BE(16);
  const height = picture.readUInt32BE(20);
  if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
    fail(`picture is ${width}x${height}, expected ${EXPECTED_WIDTH}x${EXPECTED_HEIGHT}`);
  }
  if (picture.length !== EXPECTED_BYTES) {
    fail(`picture is ${picture.length} bytes, expected ${EXPECTED_BYTES}`);
  }
}

function fingerprint(picture) {
  return createHash("sha256").update(picture).digest("hex");
}

async function publish() {
  const destinationDir = process.env.MAKEFUN_OUTPUT_DIR
    ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
    : "/output";
  const destination = join(destinationDir, "entry.png");
  const text = await readFile(storedTextPath, "utf8");
  const picture = decodeStoredPicture(text);
  inspectPng(picture);
  await mkdir(destinationDir, { recursive: true });
  await writeFile(destination, picture);
  const written = await readFile(destination);
  if (!written.equals(picture)) fail("the file on disk differs from the decoded picture");
  console.log(`wrote ${destination} (${picture.length} bytes, sha256 ${fingerprint(picture)})`);
}

publish().catch((error) => {
  console.error(`news-image-20261127: ${error.message}`);
  process.exit(1);
});
