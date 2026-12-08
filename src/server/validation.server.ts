import "@tanstack/react-start/server-only";
import { z } from "zod";
import { categories, getLocalTodayDate, locations } from "@/lib/foundigo";
import { ApiError } from "./errors.server";

export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (matches frontend validateImage)
export const ALLOWED_UPLOAD_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedUploadMime = (typeof ALLOWED_UPLOAD_MIMES)[number];

const EXTENSION_BY_MIME: Record<AllowedUploadMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const VALID_MIME_EXTENSIONS: Record<AllowedUploadMime, readonly string[]> = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
};

export function sanitizeText(value: string, multiline = false): string {
  const withoutControls = Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0);
      if (multiline && (code === 10 || code === 13)) return true;
      return code >= 32 && code !== 127;
    })
    .join("");
  return multiline
    ? withoutControls
        .replace(/\r\n/g, "\n")
        .replace(/[ \t]+/g, " ")
        .trim()
    : withoutControls.replace(/\s+/g, " ").trim();
}

export const uploadUrlRequestSchema = z
  .object({
    fileName: z
      .string()
      .min(1)
      .max(160)
      .transform((v) => sanitizeText(v)),
    contentType: z.enum(ALLOWED_UPLOAD_MIMES),
    sizeBytes: z.number().int().min(1).max(MAX_UPLOAD_IMAGE_BYTES),
  })
  .superRefine((data, ctx) => {
    const ext = data.fileName.split(".").pop()?.toLowerCase() ?? "";
    if (!VALID_MIME_EXTENSIONS[data.contentType].includes(ext)) {
      ctx.addIssue({
        code: "custom",
        path: ["fileName"],
        message: "File extension does not match declared image contentType.",
      });
    }
  });

export const createReportSchema = z
  .object({
    type: z.enum(["lost", "found"]),
    name: z
      .string()
      .transform((v) => sanitizeText(v))
      .pipe(z.string().min(2, "Item name must be at least 2 characters.").max(100)),
    category: z.string().refine((v) => categories.includes(v), {
      message: "Invalid campus category.",
    }),
    description: z
      .string()
      .transform((v) => sanitizeText(v, true))
      .pipe(z.string().min(5, "Description must be at least 5 characters.").max(1000)),
    colour: z
      .string()
      .transform((v) => sanitizeText(v))
      .pipe(z.string().max(60))
      .optional()
      .default(""),
    characteristics: z
      .string()
      .transform((v) => sanitizeText(v))
      .pipe(z.string().max(160))
      .optional()
      .default(""),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
      .refine((v) => v <= getLocalTodayDate(), {
        message: "The item date cannot be in the future.",
      }),
    time: z
      .string()
      .regex(/^(\d{2}:\d{2})?$/, "Time must use HH:MM format.")
      .optional()
      .default(""),
    location: z.string().refine((v) => locations.includes(v), {
      message: "Invalid campus location.",
    }),
    privateDetails: z
      .string()
      .transform((v) => sanitizeText(v, true))
      .pipe(z.string().max(500))
      .optional()
      .default(""),
    imageObjectPath: z
      .string()
      .min(1)
      .max(240)
      .regex(/^uploads\/[a-f0-9]+\/[a-f0-9-]+\.(jpg|png|webp)$/, "Invalid image object path.")
      .optional(),
    imageMime: z.enum(ALLOWED_UPLOAD_MIMES).optional(),
    imageBytes: z.number().int().min(1).max(MAX_UPLOAD_IMAGE_BYTES).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === "found" && data.privateDetails.trim().length < 5) {
      ctx.addIssue({
        code: "custom",
        path: ["privateDetails"],
        message:
          "Found reports must include private identifying details (at least 5 characters) for ownership verification.",
      });
    }
  });

export const verifyAnswerSchema = z
  .object({
    answer: z
      .string()
      .transform((v) => sanitizeText(v, true))
      .pipe(z.string().min(2, "Please provide an ownership answer.").max(500)),
  })
  .strict();

export const recoveryConfirmSchema = z
  .object({
    note: z
      .string()
      .transform((v) => sanitizeText(v, true))
      .pipe(z.string().max(300))
      .optional(),
  })
  .strict();

export function getExtensionForMime(mime: AllowedUploadMime): string {
  return EXTENSION_BY_MIME[mime];
}

export function detectImageMime(bytes: Uint8Array): AllowedUploadMime | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function validateImageBytes(bytes: Uint8Array, declaredMime: AllowedUploadMime): void {
  if (bytes.byteLength === 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "Uploaded image file is empty.");
  }
  if (bytes.byteLength > MAX_UPLOAD_IMAGE_BYTES) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Image must be 5 MB or smaller.");
  }
  const detected = detectImageMime(bytes);
  if (!detected) {
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Uploaded file bytes are not a valid JPG, PNG, or WebP image.",
    );
  }
  if (detected !== declaredMime) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Uploaded image content does not match the declared MIME type.",
    );
  }
}

export const authSessionCreateSchema = z.object({
  idToken: z.string().min(20).max(8192),
});

export function parseZodBody<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
      fields[key] = issue.message;
    }
    throw new ApiError(400, "VALIDATION_ERROR", "Request validation failed.", fields);
  }
  return result.data;
}
