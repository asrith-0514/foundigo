import { describe, expect, it } from "vitest";
import { ApiError } from "@/server/errors.server";
import {
  createReportSchema,
  MAX_UPLOAD_IMAGE_BYTES,
  parseZodBody,
  uploadUrlRequestSchema,
  validateImageBytes,
} from "@/server/validation.server";

describe("Server input and image validation", () => {
  it("validates upload-url requests and rejects mismatched extensions or oversized files", () => {
    const valid = parseZodBody(uploadUrlRequestSchema, {
      fileName: "headphones.webp",
      contentType: "image/webp",
      sizeBytes: 1024,
    });
    expect(valid.contentType).toBe("image/webp");

    expect(() =>
      parseZodBody(uploadUrlRequestSchema, {
        fileName: "notes.pdf",
        contentType: "image/png",
        sizeBytes: 1024,
      }),
    ).toThrow(ApiError);

    expect(() =>
      parseZodBody(uploadUrlRequestSchema, {
        fileName: "huge.jpg",
        contentType: "image/jpeg",
        sizeBytes: MAX_UPLOAD_IMAGE_BYTES + 1,
      }),
    ).toThrow(ApiError);
  });

  it("validates magic bytes for JPEG, PNG, and WebP and rejects spoofed binaries", () => {
    const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(() => validateImageBytes(validJpeg, "image/jpeg")).not.toThrow();

    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(() => validateImageBytes(validPng, "image/png")).not.toThrow();

    const validWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(() => validateImageBytes(validWebp, "image/webp")).not.toThrow();

    // Spoofed text bytes claiming to be PNG
    const spoofed = new TextEncoder().encode("not really a png image at all");
    expect(() => validateImageBytes(spoofed, "image/png")).toThrow(ApiError);

    // JPEG bytes claiming to be PNG
    expect(() => validateImageBytes(validJpeg, "image/png")).toThrow(ApiError);
  });

  it("validates report payloads and strips control characters", () => {
    const parsed = parseZodBody(createReportSchema, {
      type: "found",
      name: "  Blue\u0007 Headphones ",
      category: "Electronics",
      description: "Over-ear wireless headphones left on a study table",
      colour: "Cobalt blue",
      characteristics: "Small silver scratch",
      date: "2026-02-01",
      time: "14:30",
      location: "Library",
      privateDetails: "Sticker with initials AK inside the left earcup",
    });

    expect(parsed.name).toBe("Blue Headphones");
    expect(parsed.privateDetails).toContain("AK");

    expect(() =>
      parseZodBody(createReportSchema, {
        type: "lost",
        name: "Bottle",
        category: "UnknownCategory",
        description: "Too short? no, valid length here",
        date: "2026-02-01",
        location: "Library",
      }),
    ).toThrow(ApiError);

    expect(() =>
      parseZodBody(createReportSchema, {
        type: "lost",
        name: "Bottle",
        category: "Accessories",
        description: "Silver bottle left near gym",
        date: "2999-01-01",
        location: "Sports complex",
      }),
    ).toThrow(ApiError);

    // Found reports require >= 5 characters of privateDetails
    expect(() =>
      parseZodBody(createReportSchema, {
        type: "found",
        name: "Black wireless mouse",
        category: "Electronics",
        description: "Found a wireless mouse near desk 4",
        date: "2026-02-01",
        location: "Library",
        privateDetails: "abc",
      }),
    ).toThrow(ApiError);
  });
});
