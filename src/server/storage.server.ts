import "@tanstack/react-start/server-only";
import { randomUUID } from "node:crypto";
import { getServerEnv } from "./env.server";
import { ApiError } from "./errors.server";
import { getFirebaseStorage } from "./firebase.server";
import { stripImageMetadata } from "./image-metadata.server";
import {
  getExtensionForMime,
  MAX_UPLOAD_IMAGE_BYTES,
  validateImageBytes,
  type AllowedUploadMime,
} from "./validation.server";

export interface SignedUploadResult {
  uploadUrl: string;
  objectPath: string;
  expiresAt: string;
  maxBytes: number;
  requiredHeaders: Record<string, string>;
}

export interface VerifiedStoredImage {
  bytes: Uint8Array;
  mime: AllowedUploadMime;
  size: number;
}

export interface StorageService {
  createSignedUpload(params: {
    ownerKey: string;
    contentType: AllowedUploadMime;
  }): Promise<SignedUploadResult>;
  verifyUploadedImage(params: {
    objectPath: string;
    expectedOwnerKey: string;
    declaredMime: AllowedUploadMime;
  }): Promise<VerifiedStoredImage>;
  createSignedDownloadUrl(params: {
    objectPath: string;
    mime?: AllowedUploadMime | null;
  }): Promise<string | null>;
  deleteObject(objectPath: string): Promise<void>;
}

function getPrivateBucket() {
  const { firebaseStorageBucket } = getServerEnv();
  if (!firebaseStorageBucket) {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "FIREBASE_STORAGE_BUCKET is not configured on this server.",
    );
  }
  return getFirebaseStorage().bucket(firebaseStorageBucket);
}

export const firebaseStorageService: StorageService = {
  async createSignedUpload({ ownerKey, contentType }) {
    const bucket = getPrivateBucket();
    const ownerPrefix = ownerKey.slice(0, 16);
    const ext = getExtensionForMime(contentType);
    const objectPath = `uploads/${ownerPrefix}/${randomUUID()}.${ext}`;
    const expiresMs = Date.now() + 5 * 60 * 1000;
    const contentLengthRange = `1,${MAX_UPLOAD_IMAGE_BYTES}`;

    const [uploadUrl] = await bucket.file(objectPath).getSignedUrl({
      version: "v4",
      action: "write",
      expires: expiresMs,
      contentType,
      extensionHeaders: {
        "x-goog-content-length-range": contentLengthRange,
      },
    });

    return {
      uploadUrl,
      objectPath,
      expiresAt: new Date(expiresMs).toISOString(),
      maxBytes: MAX_UPLOAD_IMAGE_BYTES,
      requiredHeaders: {
        "Content-Type": contentType,
        "x-goog-content-length-range": contentLengthRange,
      },
    };
  },

  async verifyUploadedImage({ objectPath, expectedOwnerKey, declaredMime }) {
    const expectedPrefix = `uploads/${expectedOwnerKey.slice(0, 16)}/`;
    if (!objectPath.startsWith(expectedPrefix)) {
      throw new ApiError(403, "FORBIDDEN", "Image object path does not belong to this session.");
    }

    const bucket = getPrivateBucket();
    const file = bucket.file(objectPath);
    const [exists] = await file.exists();
    if (!exists) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Uploaded image was not found in private storage.",
      );
    }

    const [metadata] = await file.getMetadata();
    const reportedSize = Number(metadata.size ?? 0);
    if (reportedSize <= 0 || reportedSize > MAX_UPLOAD_IMAGE_BYTES) {
      await file.delete({ ignoreNotFound: true }).catch(() => {});
      throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Uploaded image exceeds the 5 MB limit.");
    }

    const [buffer] = await file.download();
    const rawBytes = new Uint8Array(buffer);
    let sanitizedBytes: Uint8Array;
    try {
      validateImageBytes(rawBytes, declaredMime);
      sanitizedBytes = stripImageMetadata(rawBytes, declaredMime);
      validateImageBytes(sanitizedBytes, declaredMime);
    } catch (error) {
      await file.delete({ ignoreNotFound: true }).catch(() => {});
      throw error;
    }

    // Overwrite stored object with EXIF/GPS-stripped bytes before making it accessible
    if (sanitizedBytes.byteLength !== rawBytes.byteLength) {
      await file.save(Buffer.from(sanitizedBytes), {
        resumable: false,
        contentType: declaredMime,
        metadata: {
          cacheControl: "private, no-store",
        },
      });
    }

    return {
      bytes: sanitizedBytes,
      mime: declaredMime,
      size: sanitizedBytes.byteLength,
    };
  },

  async createSignedDownloadUrl({ objectPath, mime }) {
    const bucket = getPrivateBucket();
    const file = bucket.file(objectPath);
    const [exists] = await file.exists();
    if (!exists) return null;

    const expiresMs = Date.now() + 60 * 1000;
    const [signedUrl] = await file.getSignedUrl({
      version: "v4",
      action: "read",
      expires: expiresMs,
      responseDisposition: "inline",
      ...(mime ? { responseType: mime } : {}),
    });

    return signedUrl;
  },

  async deleteObject(objectPath) {
    const bucket = getPrivateBucket();
    await bucket.file(objectPath).delete({ ignoreNotFound: true });
  },
};
