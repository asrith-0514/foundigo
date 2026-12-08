import "@tanstack/react-start/server-only";
import { randomBytes } from "node:crypto";

export interface ServerEnv {
  nodeEnv: string;
  isProduction: boolean;
  sessionSecret: string;
  ownerHmacSecret: string;
  trustProxyHost: boolean;
  firebaseProjectId: string | undefined;
  firebaseClientEmail: string | undefined;
  firebasePrivateKey: string | undefined;
  firebaseStorageBucket: string | undefined;
  firestoreEmulatorHost: string | undefined;
  geminiApiKey: string | undefined;
  geminiModel: string;
}

let devSessionFallback: string | undefined;

function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

export function getServerEnv(): ServerEnv {
  const nodeEnv = cleanEnvValue(process.env["NODE_ENV"]) ?? "development";
  const isProduction = nodeEnv === "production";
  const configuredSecret = cleanEnvValue(process.env["SESSION_SECRET"]);

  let sessionSecret = configuredSecret;
  if (!sessionSecret) {
    if (isProduction) {
      sessionSecret = "";
    } else {
      if (!devSessionFallback) {
        devSessionFallback = randomBytes(32).toString("hex");
      }
      sessionSecret = devSessionFallback;
    }
  }

  const configuredOwnerSecret = cleanEnvValue(process.env["OWNER_HMAC_SECRET"]);
  const ownerHmacSecret = configuredOwnerSecret ?? sessionSecret;
  const trustProxyHost =
    cleanEnvValue(process.env["VERCEL"]) === "1" ||
    cleanEnvValue(process.env["TRUST_PROXY_HOST"]) === "true";

  const rawPrivateKey = cleanEnvValue(process.env["FIREBASE_PRIVATE_KEY"]);

  return {
    nodeEnv,
    isProduction,
    sessionSecret,
    ownerHmacSecret,
    trustProxyHost,
    firebaseProjectId:
      cleanEnvValue(process.env["FIREBASE_PROJECT_ID"]) ??
      cleanEnvValue(process.env["GOOGLE_CLOUD_PROJECT"]),
    firebaseClientEmail: cleanEnvValue(process.env["FIREBASE_CLIENT_EMAIL"]),
    firebasePrivateKey: rawPrivateKey ? rawPrivateKey.replace(/\\n/g, "\n") : undefined,
    firebaseStorageBucket:
      cleanEnvValue(process.env["FIREBASE_STORAGE_BUCKET"]) ??
      cleanEnvValue(process.env["GCS_BUCKET"]),
    firestoreEmulatorHost: cleanEnvValue(process.env["FIRESTORE_EMULATOR_HOST"]),
    geminiApiKey: cleanEnvValue(process.env["GEMINI_API_KEY"]),
    geminiModel: cleanEnvValue(process.env["GEMINI_MODEL"]) ?? "gemini-2.5-flash",
  };
}

export function isFirebaseAdminConfigured(env = getServerEnv()): boolean {
  if (env.firestoreEmulatorHost && env.firebaseProjectId) {
    return true;
  }
  return Boolean(
    env.firebaseProjectId &&
    env.firebaseClientEmail &&
    env.firebasePrivateKey &&
    env.firebaseStorageBucket,
  );
}

export function isGeminiConfigured(env = getServerEnv()): boolean {
  return Boolean(env.geminiApiKey);
}
