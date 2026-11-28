// news-image-20261127 — one-image summary of the world's news of Friday 27 November 2026.
// The program writes the front-page image to /output/entry.png.
// The image is stored in this repository as base64 text (image.b64) so the
// entry stays plain UTF-8; decoding it here is deterministic and uses no network.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const encoded = readFileSync(join(here, "image.b64"), "utf8").trim();
if (!/^[A-Za-z0-9+/=]+$/.test(encoded)) {
  throw new Error("image.b64 contains characters outside the base64 alphabet");
}
const image = Buffer.from(encoded, "base64");
if (image.length === 0) {
  throw new Error("image.b64 decoded to an empty image");
}
if (image.length > 1048576) {
  throw new Error(`decoded image is ${image.length} bytes, over the 1 MiB gate limit`);
}
const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpegMagic = Buffer.from([0xff, 0xd8, 0xff]);
const isPng = image.subarray(0, 8).equals(pngMagic);
const isJpeg = image.subarray(0, 3).equals(jpegMagic);
if (!isPng && !isJpeg) throw new Error("image.b64 did not decode to a PNG or JPEG");
// The gate also caps the image at 1024 by 1024 pixels, so check the
// dimensions encoded in the file header before writing anything out.
const dimensions = isPng
  ? { width: image.readUInt32BE(16), height: image.readUInt32BE(20) }
  : jpegDimensions(image);
if (dimensions.width > 1024 || dimensions.height > 1024) {
  throw new Error(`image is ${dimensions.width}x${dimensions.height}, over the 1024x1024 gate limit`);
}

// Scan a JPEG's markers for its frame header (SOF0/SOF1/SOF2), which carries
// the height then the width as two big-endian 16-bit values.
function jpegDimensions(buf: Buffer): { width: number; height: number } {
  let offset = 2; // skip the SOI marker
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) throw new Error("malformed JPEG marker stream");
    const marker = buf[offset + 1];
    if (marker === 0xd9) break; // EOI: no frame header found
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = buf.readUInt16BE(offset + 2);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  throw new Error("no JPEG frame header found");
}
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, image);
chmodSync(outPath, 0o644);
console.log(`wrote ${outPath} (${image.length} bytes, ${isPng ? "PNG" : "JPEG"}, ${dimensions.width}x${dimensions.height})`);
