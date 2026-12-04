// make.fun bounty entry: news-image-20261203
// "Sum up 3 December's world news in one image."
// This script copies the entry image (entry.png, JPEG bytes) that sits
// beside it byte-identical into the output directory, so the harness
// picks up exactly the image reviewed in this repo. It also self-checks
// the image against the bounty limits (at most 1 MiB, 1024x1024) and
// warns on stderr when a limit is breached instead of failing silently.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1024 * 1024; // 1 MiB
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;

// The entry image lives next to this script in the repo.
const SOURCE_NAME = "entry.png";
const OUTPUT_NAME = "entry.png";

function readJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  // Walk JPEG markers until a Start Of Frame marker gives the size.
  // SOF0 (0xC0), SOF1 (0xC1), SOF2 (0xC2) all carry height/width.
  let offset = 2; // skip SOI (0xFFD8)
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) return null;
    const marker = buf[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segmentLength = buf.readUInt16BE(offset + 2);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    offset += 2 + segmentLength;
  }
  return null;
}

function readPngDimensions(buf: Buffer): { width: number; height: number } | null {
  // PNG: 8-byte signature, then the IHDR chunk holds width/height.
  if (buf.length < 33) return null;
  if (buf.readUInt32BE(12) !== 0x49484452) return null; // "IHDR"
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function main(): void {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const sourcePath = path.join(scriptDir, SOURCE_NAME);
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const outputPath = path.join(outputDir, OUTPUT_NAME);

  if (!fs.existsSync(sourcePath)) {
    console.error(`error: entry image not found next to main.ts: ${sourcePath}`);
    process.exit(1);
  }

  const image = fs.readFileSync(sourcePath);

  // Self-check against the bounty limits, before copying.
  if (image.length > MAX_BYTES) {
    console.error(
      `warning: entry image is ${image.length} bytes, over the 1 MiB limit (${MAX_BYTES} bytes)`
    );
  }
  let dimensions: { width: number; height: number } | null = null;
  if (image[0] === 0xff && image[1] === 0xd8) {
    dimensions = readJpegDimensions(image);
  } else if (
    image.length >= 8 &&
    image[0] === 0x89 && image[1] === 0x50 && image[2] === 0x4e && image[3] === 0x47
  ) {
    dimensions = readPngDimensions(image);
  }
  if (dimensions === null) {
    console.error("warning: could not read image dimensions from the file header");
  } else if (dimensions.width !== EXPECTED_WIDTH || dimensions.height !== EXPECTED_HEIGHT) {
    console.error(
      `warning: entry image is ${dimensions.width}x${dimensions.height}, expected ${EXPECTED_WIDTH}x${EXPECTED_HEIGHT}`
    );
  }

  fs.mkdirSync(outputDir, { recursive: true });
  fs.copyFileSync(sourcePath, outputPath);
  console.log(`wrote ${outputPath} (${image.length} bytes)`);
}

main();
