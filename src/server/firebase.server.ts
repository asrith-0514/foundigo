import "@tanstack/react-start/server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";
import { getServerEnv, isFirebaseAdminConfigured } from "./env.server";
import { ApiError } from "./errors.server";

let cachedApp: App | undefined;

export function getFirebaseAdminApp(): App {
  if (cachedApp) return cachedApp;
  const existing = getApps()[0];
  if (existing) {
    cachedApp = existing;
    return existing;
  }

  const env = getServerEnv();
  if (!isFirebaseAdminConfigured(env)) {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "Firebase Admin credentials are not configured on this server.",
    );
  }

  if (env.firestoreEmulatorHost) {
    cachedApp = initializeApp({
      projectId: env.firebaseProjectId ?? "foundigo-emulator",
      ...(env.firebaseStorageBucket ? { storageBucket: env.firebaseStorageBucket } : {}),
    });
    return cachedApp;
  }

  cachedApp = initializeApp({
    credential: cert({
      projectId: env.firebaseProjectId!,
      clientEmail: env.firebaseClientEmail!,
      privateKey: env.firebasePrivateKey!,
    }),
    storageBucket: env.firebaseStorageBucket!,
  });
  return cachedApp;
}

export function getFirestoreDb(): Firestore {
  return getFirestore(getFirebaseAdminApp());
}

export function getFirebaseStorage(): Storage {
  return getStorage(getFirebaseAdminApp());
}

export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}
