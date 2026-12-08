import "@tanstack/react-start/server-only";
import { createHmac } from "node:crypto";
import { getServerEnv } from "./env.server";
import { ApiError } from "./errors.server";
import { getFirebaseAuth } from "./firebase.server";

export const SESSION_COOKIE_NAME = "foundigo_session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SECONDS * 1000;
const MAX_RECENT_AUTH_AGE_SECONDS = 5 * 60;

export interface DecodedFirebaseTokenLike {
  uid: string;
  email?: string | undefined;
  email_verified?: boolean | undefined;
  name?: string | undefined;
  auth_time?: number | undefined;
  exp?: number | undefined;
  firebase?:
    | {
        sign_in_provider?: string | undefined;
      }
    | undefined;
}

export interface AuthVerifier {
  verifyIdToken(idToken: string): Promise<DecodedFirebaseTokenLike>;
  createSessionCookie(idToken: string, expiresInMs: number): Promise<string>;
  verifySessionCookie(sessionCookie: string): Promise<DecodedFirebaseTokenLike>;
  revokeRefreshTokens(uid: string): Promise<void>;
}

export interface AuthSession {
  uid: string;
  ownerKey: string;
  email: string | null;
  displayName: string | null;
  provider: "google.com";
}

function getOwnerSecret(): string {
  const env = getServerEnv();
  const secret = env.ownerHmacSecret;
  if (!secret || (env.isProduction && secret.length < 32)) {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "SESSION_SECRET / OWNER_HMAC_SECRET (minimum 32 characters) must be configured in production.",
    );
  }
  return secret;
}

export function hashOwnerKey(uid: string): string {
  return createHmac("sha256", getOwnerSecret()).update(`owner:${uid}`).digest("hex");
}

function parseCookies(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) return map;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name && !map.has(name)) {
      map.set(name, val);
    }
  }
  return map;
}

export function extractSessionCookieToken(request: Request): string | null {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies.get(SESSION_COOKIE_NAME);
  return token && token.length > 0 ? token : null;
}

export function validateDecodedGoogleToken(
  decoded: DecodedFirebaseTokenLike,
  options?: { requireRecentAuth?: boolean; nowSeconds?: number },
): AuthSession {
  if (!decoded.uid || typeof decoded.uid !== "string") {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid authentication token.");
  }

  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof decoded.exp === "number" && decoded.exp <= nowSeconds) {
    throw new ApiError(401, "UNAUTHORIZED", "Your authentication session has expired.");
  }

  const provider = decoded.firebase?.sign_in_provider;
  if (provider !== "google.com") {
    throw new ApiError(403, "FORBIDDEN", "Only Google Sign-In accounts are supported.");
  }

  const email = typeof decoded.email === "string" ? decoded.email.trim() : "";
  if (decoded.email_verified !== true || !email) {
    throw new ApiError(403, "FORBIDDEN", "A verified Google account email address is required.");
  }

  if (options?.requireRecentAuth) {
    if (
      typeof decoded.auth_time !== "number" ||
      nowSeconds - decoded.auth_time > MAX_RECENT_AUTH_AGE_SECONDS
    ) {
      throw new ApiError(
        401,
        "UNAUTHORIZED",
        "Recent Google sign-in is required. Please sign in again.",
      );
    }
  }

  return {
    uid: decoded.uid,
    ownerKey: hashOwnerKey(decoded.uid),
    email,
    displayName:
      typeof decoded.name === "string" && decoded.name.trim() ? decoded.name.trim() : null,
    provider: "google.com",
  };
}

export const firebaseAuthVerifier: AuthVerifier = {
  async verifyIdToken(idToken) {
    const auth = getFirebaseAuth();
    return (await auth.verifyIdToken(idToken, true)) as DecodedFirebaseTokenLike;
  },
  async createSessionCookie(idToken, expiresInMs) {
    const auth = getFirebaseAuth();
    return auth.createSessionCookie(idToken, { expiresIn: expiresInMs });
  },
  async verifySessionCookie(sessionCookie) {
    const auth = getFirebaseAuth();
    return (await auth.verifySessionCookie(sessionCookie, true)) as DecodedFirebaseTokenLike;
  },
  async revokeRefreshTokens(uid) {
    const auth = getFirebaseAuth();
    await auth.revokeRefreshTokens(uid);
  },
};

export async function readOptionalAuthSession(
  request: Request,
  verifier: AuthVerifier = firebaseAuthVerifier,
): Promise<{ session: AuthSession | null; staleCookie: boolean }> {
  const token = extractSessionCookieToken(request);
  if (!token) {
    return { session: null, staleCookie: false };
  }
  try {
    const decoded = await verifier.verifySessionCookie(token);
    const session = validateDecodedGoogleToken(decoded);
    return { session, staleCookie: false };
  } catch {
    return { session: null, staleCookie: true };
  }
}

export async function requireAuthSession(
  request: Request,
  verifier: AuthVerifier = firebaseAuthVerifier,
): Promise<AuthSession> {
  const token = extractSessionCookieToken(request);
  if (!token) {
    throw new ApiError(401, "UNAUTHORIZED", "Sign in with Google to continue.");
  }

  let decoded: DecodedFirebaseTokenLike;
  try {
    decoded = await verifier.verifySessionCookie(token);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      401,
      "UNAUTHORIZED",
      "Your session has expired or is invalid. Please sign in with Google again.",
    );
  }

  return validateDecodedGoogleToken(decoded);
}

export function buildAuthSessionCookie(sessionCookieValue: string): string {
  const { isProduction } = getServerEnv();
  const parts = [
    `${SESSION_COOKIE_NAME}=${sessionCookieValue}`,
    "Path=/",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearAuthSessionCookie(): string {
  const { isProduction } = getServerEnv();
  const parts = [`${SESSION_COOKIE_NAME}=`, "Path=/", "Max-Age=0", "HttpOnly", "SameSite=Lax"];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function getExpectedHost(request: Request): string {
  const { trustProxyHost } = getServerEnv();
  if (trustProxyHost) {
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedHost) return forwardedHost;
  }
  const hostHeader = request.headers.get("host")?.trim().toLowerCase();
  if (hostHeader) return hostHeader;
  return new URL(request.url).host.toLowerCase();
}

export function assertSameOrigin(request: Request): void {
  const expectedHost = getExpectedHost(request);
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();

  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ApiError(403, "FORBIDDEN", "Cross-site mutation rejected.");
  }

  const sourceHeader = originHeader ?? refererHeader;
  if (!sourceHeader) {
    if (fetchSite === "same-origin") return;
    throw new ApiError(403, "FORBIDDEN", "Missing Origin or Referer header on mutation request.");
  }

  let sourceUrl: URL;
  try {
    sourceUrl = new URL(sourceHeader);
  } catch {
    throw new ApiError(403, "FORBIDDEN", "Invalid Origin or Referer header.");
  }
  if (sourceUrl.protocol !== "http:" && sourceUrl.protocol !== "https:") {
    throw new ApiError(403, "FORBIDDEN", "Unsupported Origin protocol.");
  }
  if (!expectedHost || sourceUrl.host.toLowerCase() !== expectedHost) {
    throw new ApiError(403, "FORBIDDEN", "Cross-origin mutation rejected.");
  }
}
