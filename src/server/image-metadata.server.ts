import "@tanstack/react-start/server-only";
import type { AllowedUploadMime } from "./validation.server";

/**
 * Strips EXIF, GPS, XMP, and text metadata chunks from JPEG, PNG, and WebP buffers
 * without native dependencies so images are sanitized before storage/serving.
 */
export function stripImageMetadata(bytes: Uint8Array, mime: AllowedUploadMime): Uint8Array {
  if (mime === "image/jpeg") return stripJpegMetadata(bytes);
  if (mime === "image/png") return stripPngMetadata(bytes);
  if (mime === "image/webp") return stripWebpMetadata(bytes);
  return bytes;
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }

  const out: number[] = [0xff, 0xd8];
  let i = 2;

  while (i < bytes.length) {
    if (bytes[i] !== 0xff) {
      // Unexpected byte outside marker framing; copy remainder safely
      for (let k = i; k < bytes.length; k++) out.push(bytes[k]!);
      break;
    }

    // Skip fill 0xFF bytes
    while (i + 1 < bytes.length && bytes[i + 1] === 0xff) {
      i += 1;
    }
    if (i + 1 >= bytes.length) break;

    const marker = bytes[i + 1]!;

    // EOI (End of Image)
    if (marker === 0xd9) {
      out.push(0xff, 0xd9);
      break;
    }

    // SOS (Start of Scan): copy SOS header + entropy-coded scan until EOI
    if (marker === 0xda) {
      for (let k = i; k < bytes.length; k++) out.push(bytes[k]!);
      break;
    }

    // Standalone markers without length (RST0..RST7, TEM)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(0xff, marker);
      i += 2;
      continue;
    }

    if (i + 3 >= bytes.length) break;
    const segLen = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (segLen < 2 || i + 2 + segLen > bytes.length) {
      for (let k = i; k < bytes.length; k++) out.push(bytes[k]!);
      break;
    }

    // Strip APP1..APP15 (0xE1..0xEF, including EXIF/GPS/XMP/IPTC) and COM (0xFE).
    // Keep APP0 (JFIF, 0xE0) and all image decoding tables/frames.
    const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadataSegment) {
      for (let k = i; k < i + 2 + segLen; k++) {
        out.push(bytes[k]!);
      }
    }

    i += 2 + segLen;
  }

  return new Uint8Array(out);
}

const PNG_KEEP_CHUNKS = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "sRGB"]);

function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 8) return bytes;

  const out: number[] = [];
  for (let k = 0; k < 8; k++) out.push(bytes[k]!);

  let i = 8;
  while (i + 12 <= bytes.length) {
    const len =
      ((bytes[i]! << 24) | (bytes[i + 1]! << 16) | (bytes[i + 2]! << 8) | bytes[i + 3]!) >>> 0;
    const totalChunkBytes = 12 + len;
    if (i + totalChunkBytes > bytes.length) break;

    const type = String.fromCharCode(bytes[i + 4]!, bytes[i + 5]!, bytes[i + 6]!, bytes[i + 7]!);

    if (PNG_KEEP_CHUNKS.has(type)) {
      for (let k = i; k < i + totalChunkBytes; k++) {
        out.push(bytes[k]!);
      }
    }

    i += totalChunkBytes;
    if (type === "IEND") break;
  }

  return new Uint8Array(out);
}

function stripWebpMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 12) return bytes;

  const chunks: Uint8Array[] = [];
  let i = 12;

  while (i + 8 <= bytes.length) {
    const fourCc = String.fromCharCode(bytes[i]!, bytes[i + 1]!, bytes[i + 2]!, bytes[i + 3]!);
    const chunkSize =
      (bytes[i + 4]! | (bytes[i + 5]! << 8) | (bytes[i + 6]! << 16) | (bytes[i + 7]! << 24)) >>> 0;
    const paddedSize = chunkSize + (chunkSize % 2);
    const totalChunkBytes = 8 + paddedSize;
    if (i + totalChunkBytes > bytes.length) break;

    if (fourCc !== "EXIF" && fourCc !== "XMP ") {
      const slice = bytes.slice(i, i + totalChunkBytes);
      // Clear EXIF (bit 3) and XMP (bit 2) flags in VP8X extended header if present
      if (fourCc === "VP8X" && slice.length >= 12) {
        slice[8] = slice[8]! & ~0x0c;
      }
      chunks.push(slice);
    }

    i += totalChunkBytes;
  }

  const payloadLength = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const riffSize = 4 + payloadLength;
  const out = new Uint8Array(8 + riffSize);

  // "RIFF"
  out[0] = 0x52;
  out[1] = 0x49;
  out[2] = 0x46;
  out[3] = 0x46;
  out[4] = riffSize & 0xff;
  out[5] = (riffSize >>> 8) & 0xff;
  out[6] = (riffSize >>> 16) & 0xff;
  out[7] = (riffSize >>> 24) & 0xff;
  // "WEBP"
  out[8] = 0x57;
  out[9] = 0x45;
  out[10] = 0x42;
  out[11] = 0x50;

  let offset = 12;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return out;
}
