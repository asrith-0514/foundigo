import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signOut,
  type Auth,
} from "firebase/auth";

function readClientEnv(key: string): string {
  const value = import.meta.env[key];
  return typeof value === "string" ? value.trim() : "";
}

export function getFirebaseClientConfig() {
  return {
    apiKey: readClientEnv("VITE_FIREBASE_API_KEY"),
    authDomain: readClientEnv("VITE_FIREBASE_AUTH_DOMAIN"),
    projectId: readClientEnv("VITE_FIREBASE_PROJECT_ID"),
    appId: readClientEnv("VITE_FIREBASE_APP_ID"),
  };
}

export function isFirebaseClientConfigured(): boolean {
  const cfg = getFirebaseClientConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

let cachedClientApp: FirebaseApp | undefined;

function getClientAuth(): Auth {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Google Sign-In is not configured on this client yet.");
  }
  if (!cachedClientApp) {
    cachedClientApp = getApps().length > 0 ? getApp() : initializeApp(getFirebaseClientConfig());
  }
  return getAuth(cachedClientApp);
}

export async function signInWithGoogleForIdToken(): Promise<string> {
  const auth = getClientAuth();
  // Keep Firebase tokens strictly in memory; persistent auth uses the HttpOnly server session cookie
  await setPersistence(auth, inMemoryPersistence);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const result = await signInWithPopup(auth, provider);
    return await result.user.getIdToken(true);
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      throw new Error("Google Sign-In was cancelled before completion.");
    }
    if (code === "auth/popup-blocked") {
      throw new Error(
        "Sign-in popup was blocked by the browser. Please allow popups and try again.",
      );
    }
    throw new Error("Google Sign-In failed. Please try again.");
  }
}

export async function signOutFirebaseClient(): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  try {
    const auth = getClientAuth();
    await signOut(auth);
  } catch {
    /* Server session cookie clearing still runs even if client cleanup throws. */
  }
}
