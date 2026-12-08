import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { SignInRequiredNotice } from "@/components/foundigo/shared";
import {
  clearFoundigoQueriesOnAuthChange,
  foundigoService,
  myReportsOptions,
} from "@/lib/foundigo";
import { ApiError } from "@/server/errors.server";
import type { AiService } from "@/server/gemini.server";
import {
  handleConfirmMatchRecovery,
  handleCreateAuthSession,
  handleCreateReport,
  handleCreateUploadUrl,
  handleGetAuthSession,
  handleGetMatchVerification,
  handleGetReportById,
  handleGetReportImage,
  handleListMatches,
  handleListReports,
  handleLogout,
  handleSubmitMatchVerification,
  type HandlerDeps,
} from "@/server/handlers.server";
import type {
  FoundigoRepository,
  MatchRecord,
  NotificationRecord,
  PrivateReportRecord,
  PublicReportRecord,
} from "@/server/repositories.server";
import {
  SESSION_MAX_AGE_SECONDS,
  type AuthVerifier,
  type DecodedFirebaseTokenLike,
} from "@/server/session.server";
import type { StorageService } from "@/server/storage.server";
import { createTestQueryClient, renderAppAt } from "./test-utils";

function createAuthHarness() {
  const publicReports = new Map<string, PublicReportRecord>();
  const privateReports = new Map<string, PrivateReportRecord>();
  const matches = new Map<string, MatchRecord>();
  const rateBuckets = new Map<string, { count: number; resetAtMs: number }>();
  const notifications: NotificationRecord[] = [];
  const storedObjects = new Map<string, Uint8Array>();

  const idTokenRegistry = new Map<string, DecodedFirebaseTokenLike>();
  const sessionRegistry = new Map<string, DecodedFirebaseTokenLike>();
  const revokedUids = new Set<string>();

  const repo: FoundigoRepository = {
    async consumeRateLimit({ key, maxRequests, windowMs, nowMs = Date.now() }) {
      const bucket = rateBuckets.get(key);
      if (!bucket || bucket.resetAtMs <= nowMs) {
        rateBuckets.set(key, { count: 1, resetAtMs: nowMs + windowMs });
        return;
      }
      if (bucket.count + 1 > maxRequests) {
        throw new ApiError(429, "RATE_LIMITED", "Too many requests.");
      }
      bucket.count += 1;
    },
    async createReportWithPrivate(pub, priv) {
      publicReports.set(pub.id, pub);
      privateReports.set(priv.reportId, priv);
    },
    async listPublicReports() {
      return Array.from(publicReports.values())
        .filter((r) => r.status === "open" || r.status === "matched")
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    async listReportsByOwner(ownerKey) {
      return Array.from(privateReports.values())
        .filter((p) => p.ownerKey === ownerKey)
        .map((p) => publicReports.get(p.reportId)!)
        .filter(Boolean);
    },
    async getPublicReportById(id) {
      return publicReports.get(id) ?? null;
    },
    async getPrivateReportById(id) {
      return privateReports.get(id) ?? null;
    },
    async listOpenOppositeReports(type) {
      return Array.from(publicReports.values()).filter(
        (r) => r.type === type && (r.status === "open" || r.status === "matched"),
      );
    },
    async createMatchIfAbsent(match) {
      if (matches.has(match.id)) return false;
      matches.set(match.id, match);
      return true;
    },
    async listMatchesForOwner(ownerKey) {
      return Array.from(matches.values()).filter(
        (m) => m.lostOwnerKey === ownerKey || m.foundOwnerKey === ownerKey,
      );
    },
    async getMatchById(id) {
      return matches.get(id) ?? null;
    },
    async submitVerificationAttemptTransaction({ matchId, claimantKey }) {
      const m = matches.get(matchId);
      if (!m) throw new ApiError(404, "NOT_FOUND", "Match not found.");
      if (m.lostOwnerKey !== claimantKey) {
        throw new ApiError(403, "FORBIDDEN", "Only the lost-item reporter can verify ownership.");
      }
      return {
        matched: false,
        alreadyVerified: false,
        status: m.status,
        attemptsLeft: m.attemptsLeft,
        lostOwnerKey: m.lostOwnerKey,
        foundOwnerKey: m.foundOwnerKey,
      };
    },
    async confirmRecoveryParticipant({ matchId, actorKey }) {
      const m = matches.get(matchId);
      if (!m) throw new ApiError(404, "NOT_FOUND", "Match not found.");
      if (m.lostOwnerKey !== actorKey && m.foundOwnerKey !== actorKey) {
        throw new ApiError(403, "FORBIDDEN", "Unauthorized.");
      }
      throw new ApiError(409, "CONFLICT", "Not verified yet.");
    },
    async createNotification(n) {
      notifications.push(n);
    },
  };

  const storage: StorageService = {
    async createSignedUpload({ ownerKey }) {
      const objectPath = `uploads/${ownerKey.slice(0, 16)}/00000000-0000-4000-8000-000000000011.png`;
      return {
        uploadUrl: `https://storage.example.test/${objectPath}`,
        objectPath,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        maxBytes: 5 * 1024 * 1024,
        requiredHeaders: { "x-goog-content-length-range": "1,5242880" },
      };
    },
    async verifyUploadedImage({ objectPath, declaredMime }) {
      const bytes = storedObjects.get(objectPath);
      if (!bytes) throw new ApiError(400, "VALIDATION_ERROR", "Missing image.");
      return { bytes, mime: declaredMime, size: bytes.byteLength };
    },
    async createSignedDownloadUrl({ objectPath }) {
      if (!storedObjects.has(objectPath)) return null;
      return `https://signed-download.example.test/${objectPath}`;
    },
    async deleteObject(objectPath) {
      storedObjects.delete(objectPath);
    },
  };

  const ai: AiService = {
    async extractAttributes() {
      return null;
    },
    async assessMatch() {
      return null;
    },
  };

  const auth: AuthVerifier = {
    async verifyIdToken(idToken) {
      const record = idTokenRegistry.get(idToken);
      if (!record) {
        throw new Error("auth/argument-error: invalid ID token");
      }
      if (typeof record.exp === "number" && record.exp <= Math.floor(Date.now() / 1000)) {
        throw new Error("auth/id-token-expired");
      }
      if (revokedUids.has(record.uid)) {
        throw new Error("auth/id-token-revoked");
      }
      return record;
    },
    async createSessionCookie(idToken, expiresInMs) {
      const record = idTokenRegistry.get(idToken);
      if (!record) throw new Error("auth/invalid-id-token");
      const cookieValue = `fb_sess_${record.uid}_${sessionRegistry.size + 1}`;
      sessionRegistry.set(cookieValue, {
        ...record,
        exp: Math.floor((Date.now() + expiresInMs) / 1000),
      });
      return cookieValue;
    },
    async verifySessionCookie(sessionCookie) {
      const record = sessionRegistry.get(sessionCookie);
      if (!record) {
        throw new Error("auth/session-cookie-invalid");
      }
      if (revokedUids.has(record.uid)) {
        throw new Error("auth/session-cookie-revoked");
      }
      if (typeof record.exp === "number" && record.exp <= Math.floor(Date.now() / 1000)) {
        throw new Error("auth/session-cookie-expired");
      }
      return record;
    },
    async revokeRefreshTokens(uid) {
      revokedUids.add(uid);
    },
  };

  return {
    deps: { repo, storage, ai, auth } satisfies HandlerDeps,
    idTokenRegistry,
    sessionRegistry,
    revokedUids,
    storedObjects,
  };
}

function cookiePair(res: Response): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

describe("Firebase Google Authentication integration", () => {
  it("authenticates personal @gmail.com Google accounts with a 7-day HttpOnly session cookie", async () => {
    const { deps, idTokenRegistry } = createAuthHarness();
    const nowSec = Math.floor(Date.now() / 1000);
    const idToken = "valid_personal_gmail_id_token_12345";
    idTokenRegistry.set(idToken, {
      uid: "google-uid-alice",
      email: "alice.personal@gmail.com",
      email_verified: true,
      name: "Alice Personal",
      auth_time: nowSec - 10,
      exp: nowSec + 3600,
      firebase: { sign_in_provider: "google.com" },
    });

    const exchangeRes = await handleCreateAuthSession(
      new Request("http://localhost:8080/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:8080" },
        body: JSON.stringify({ idToken }),
      }),
      deps,
    );
    expect(exchangeRes.status).toBe(200);
    const setCookie = exchangeRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("foundigo_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain(`Max-Age=${SESSION_MAX_AGE_SECONDS}`);

    const exchangeBody = (await exchangeRes.json()) as {
      authenticated: boolean;
      user: { email: string; displayName: string };
    };
    expect(exchangeBody.authenticated).toBe(true);
    expect(exchangeBody.user.email).toBe("alice.personal@gmail.com");

    // GET /api/auth/session validates session cookie cleanly
    const statusRes = await handleGetAuthSession(
      new Request("http://localhost:8080/api/auth/session", {
        headers: { cookie: cookiePair(exchangeRes) },
      }),
      deps,
    );
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as {
      authenticated: boolean;
      user: { email: string };
    };
    expect(statusJson.authenticated).toBe(true);
    expect(statusJson.user.email).toBe("alice.personal@gmail.com");
  });

  it("rejects invalid, expired, stale, non-Google, and unverified ID tokens", async () => {
    const { deps, idTokenRegistry } = createAuthHarness();
    const nowSec = Math.floor(Date.now() / 1000);

    // Invalid / unknown token
    const invalidRes = await handleCreateAuthSession(
      new Request("http://localhost:8080/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:8080" },
        body: JSON.stringify({ idToken: "invalid_forged_token_0000000000" }),
      }),
      deps,
    );
    expect(invalidRes.status).toBe(401);
    expect(invalidRes.headers.get("set-cookie")).toBeNull();

    // Expired ID token
    idTokenRegistry.set("expired_token_1234567890", {
      uid: "u-expired",
      email: "exp@gmail.com",
      email_verified: true,
      auth_time: nowSec - 7200,
      exp: nowSec - 60,
      firebase: { sign_in_provider: "google.com" },
    });
    const expiredRes = await handleCreateAuthSession(
      new Request("http://localhost:8080/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:8080" },
        body: JSON.stringify({ idToken: "expired_token_1234567890" }),
      }),
      deps,
    );
    expect(expiredRes.status).toBe(401);

    // Stale auth_time (> 5 minutes ago)
    idTokenRegistry.set("stale_auth_token_1234567890", {
      uid: "u-stale",
      email: "stale@gmail.com",
      email_verified: true,
      auth_time: nowSec - 600,
      exp: nowSec + 3000,
      firebase: { sign_in_provider: "google.com" },
    });
    const staleRes = await handleCreateAuthSession(
      new Request("http://localhost:8080/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:8080" },
        body: JSON.stringify({ idToken: "stale_auth_token_1234567890" }),
      }),
      deps,
    );
    expect(staleRes.status).toBe(401);

    // Unsupported provider (e.g., password instead of google.com)
    idTokenRegistry.set("password_provider_token_1234", {
      uid: "u-pwd",
      email: "pwd@gmail.com",
      email_verified: true,
      auth_time: nowSec - 5,
      exp: nowSec + 3600,
      firebase: { sign_in_provider: "password" },
    });
    const providerRes = await handleCreateAuthSession(
      new Request("http://localhost:8080/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:8080" },
        body: JSON.stringify({ idToken: "password_provider_token_1234" }),
      }),
      deps,
    );
    expect(providerRes.status).toBe(403);

    // Unverified Google email
    idTokenRegistry.set("unverified_google_token_1234", {
      uid: "u-unverified",
      email: "unverified@gmail.com",
      email_verified: false,
      auth_time: nowSec - 5,
      exp: nowSec + 3600,
      firebase: { sign_in_provider: "google.com" },
    });
    const unverifiedRes = await handleCreateAuthSession(
      new Request("http://localhost:8080/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:8080" },
        body: JSON.stringify({ idToken: "unverified_google_token_1234" }),
      }),
      deps,
    );
    expect(unverifiedRes.status).toBe(403);
  });

  it("blocks unauthenticated requests on protected endpoints while keeping public catalog open", async () => {
    const { deps } = createAuthHarness();

    expect(
      (
        await handleCreateUploadUrl(
          new Request("http://localhost:8080/api/reports/upload-url", {
            method: "POST",
            headers: { "content-type": "application/json", origin: "http://localhost:8080" },
            body: JSON.stringify({ fileName: "a.png", contentType: "image/png", sizeBytes: 12 }),
          }),
          deps,
        )
      ).status,
    ).toBe(401);

    expect(
      (
        await handleCreateReport(
          new Request("http://localhost:8080/api/reports", {
            method: "POST",
            headers: { "content-type": "application/json", origin: "http://localhost:8080" },
            body: JSON.stringify({
              type: "lost",
              name: "Keys",
              category: "Accessories",
              description: "Keys with blue lanyard",
              date: "2026-02-01",
              location: "Library",
            }),
          }),
          deps,
        )
      ).status,
    ).toBe(401);

    expect(
      (await handleListReports(new Request("http://localhost:8080/api/reports?scope=mine"), deps))
        .status,
    ).toBe(401);

    expect(
      (
        await handleGetReportImage(
          new Request("http://localhost:8080/api/reports/rpt_1/image"),
          "rpt_1",
          deps,
        )
      ).status,
    ).toBe(401);

    expect(
      (await handleListMatches(new Request("http://localhost:8080/api/matches"), deps)).status,
    ).toBe(401);

    expect(
      (
        await handleGetMatchVerification(
          new Request("http://localhost:8080/api/matches/mch_1/verification"),
          "mch_1",
          deps,
        )
      ).status,
    ).toBe(401);

    expect(
      (
        await handleSubmitMatchVerification(
          new Request("http://localhost:8080/api/matches/mch_1/verification", {
            method: "POST",
            headers: { "content-type": "application/json", origin: "http://localhost:8080" },
            body: JSON.stringify({ answer: "test answer" }),
          }),
          "mch_1",
          deps,
        )
      ).status,
    ).toBe(401);

    expect(
      (
        await handleConfirmMatchRecovery(
          new Request("http://localhost:8080/api/matches/mch_1/recovery", {
            method: "POST",
            headers: { origin: "http://localhost:8080" },
          }),
          "mch_1",
          deps,
        )
      ).status,
    ).toBe(401);

    // Public catalog remains open without login
    const publicRes = await handleListReports(
      new Request("http://localhost:8080/api/reports?scope=public"),
      deps,
    );
    expect(publicRes.status).toBe(200);
  });

  it("rejects expired session cookies, revokes and clears cookie on logout, and isolates cross-user reports", async () => {
    const { deps, idTokenRegistry, sessionRegistry, storedObjects } = createAuthHarness();
    const nowSec = Math.floor(Date.now() / 1000);

    const aliceToken = "alice_google_token_1234567890";
    const bobToken = "bob_google_token_1234567890";
    idTokenRegistry.set(aliceToken, {
      uid: "uid-alice-001",
      email: "alice@gmail.com",
      email_verified: true,
      name: "Alice",
      auth_time: nowSec,
      exp: nowSec + 3600,
      firebase: { sign_in_provider: "google.com" },
    });
    idTokenRegistry.set(bobToken, {
      uid: "uid-bob-002",
      email: "bob@gmail.com",
      email_verified: true,
      name: "Bob",
      auth_time: nowSec,
      exp: nowSec + 3600,
      firebase: { sign_in_provider: "google.com" },
    });

    const aliceCookie = cookiePair(
      await handleCreateAuthSession(
        new Request("http://localhost:8080/api/auth/session", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:8080" },
          body: JSON.stringify({ idToken: aliceToken }),
        }),
        deps,
      ),
    );
    const bobCookie = cookiePair(
      await handleCreateAuthSession(
        new Request("http://localhost:8080/api/auth/session", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:8080" },
          body: JSON.stringify({ idToken: bobToken }),
        }),
        deps,
      ),
    );

    // Alice uploads an image and creates a found report
    const uploadRes = await handleCreateUploadUrl(
      new Request("http://localhost:8080/api/reports/upload-url", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: aliceCookie,
        },
        body: JSON.stringify({ fileName: "wallet.png", contentType: "image/png", sizeBytes: 12 }),
      }),
      deps,
    );
    const { objectPath } = (await uploadRes.json()) as { objectPath: string };
    storedObjects.set(objectPath, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]));

    const aliceReportRes = await handleCreateReport(
      new Request("http://localhost:8080/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: aliceCookie,
        },
        body: JSON.stringify({
          type: "found",
          name: "Tan leather notebook",
          category: "Books",
          description: "Hardcover notebook found on third floor table",
          date: "2026-02-10",
          location: "Library",
          privateDetails: "Handwritten quote inside back page",
          imageObjectPath: objectPath,
          imageMime: "image/png",
          imageBytes: 8,
        }),
      }),
      deps,
    );
    expect(aliceReportRes.status).toBe(201);
    const { report: aliceReport } = (await aliceReportRes.json()) as { report: { id: string } };

    // Cross-user isolation: Bob's scope=mine is empty, Bob sees isOwner: false, Bob gets 404 on Alice's private image
    const bobMineRes = await handleListReports(
      new Request("http://localhost:8080/api/reports?scope=mine", {
        headers: { cookie: bobCookie },
      }),
      deps,
    );
    expect(((await bobMineRes.json()) as { reports: unknown[] }).reports).toHaveLength(0);

    const bobDetailRes = await handleGetReportById(
      new Request(`http://localhost:8080/api/reports/${aliceReport.id}`, {
        headers: { cookie: bobCookie },
      }),
      aliceReport.id,
      deps,
    );
    expect(bobDetailRes.status).toBe(200);
    const bobDetailJson = (await bobDetailRes.json()) as {
      isOwner: boolean;
      relatedMatchId: string | null;
    };
    expect(bobDetailJson.isOwner).toBe(false);
    expect(bobDetailJson.relatedMatchId).toBeNull();

    // Unauthenticated public detail also succeeds without exposing ownership or private fields
    const unauthDetailRes = await handleGetReportById(
      new Request(`http://localhost:8080/api/reports/${aliceReport.id}`),
      aliceReport.id,
      deps,
    );
    expect(unauthDetailRes.status).toBe(200);
    expect(await unauthDetailRes.text()).not.toContain("Handwritten quote");

    const bobImgRes = await handleGetReportImage(
      new Request(`http://localhost:8080/api/reports/${aliceReport.id}/image`, {
        headers: { cookie: bobCookie },
      }),
      aliceReport.id,
      deps,
    );
    expect(bobImgRes.status).toBe(404);

    // Expire Bob's session cookie and check both protected failure and GET session cookie cleanup
    const bobCookieVal = bobCookie.split("=")[1]!;
    sessionRegistry.get(bobCookieVal)!.exp = nowSec - 30;
    const bobExpiredMine = await handleListReports(
      new Request("http://localhost:8080/api/reports?scope=mine", {
        headers: { cookie: bobCookie },
      }),
      deps,
    );
    expect(bobExpiredMine.status).toBe(401);

    const clearExpiredRes = await handleGetAuthSession(
      new Request("http://localhost:8080/api/auth/session", { headers: { cookie: bobCookie } }),
      deps,
    );
    expect(clearExpiredRes.status).toBe(200);
    expect(clearExpiredRes.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(((await clearExpiredRes.json()) as { authenticated: boolean }).authenticated).toBe(
      false,
    );

    // Logout clears cookie and revokes Alice's session so old cookie is immediately rejected
    const logoutRes = await handleLogout(
      new Request("http://localhost:8080/api/auth/logout", {
        method: "POST",
        headers: { origin: "http://localhost:8080", cookie: aliceCookie },
      }),
      deps,
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");

    const postLogoutMine = await handleListReports(
      new Request("http://localhost:8080/api/reports?scope=mine", {
        headers: { cookie: aliceCookie },
      }),
      deps,
    );
    expect(postLogoutMine.status).toBe(401);
  });

  it("clears React Query caches on auth change and surfaces Firebase sign-in errors cleanly", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(myReportsOptions.queryKey, {
      status: "ready",
      items: [
        {
          id: "rpt_cached",
          name: "Cached Private Item",
          category: "Bags",
          type: "lost",
          date: "2026-02-01",
          location: "Library",
          status: "open",
        },
      ],
      message: "",
    });
    expect(queryClient.getQueryData(myReportsOptions.queryKey)).toBeTruthy();

    await clearFoundigoQueriesOnAuthChange(queryClient);
    expect(queryClient.getQueryData(myReportsOptions.queryKey)).toBeUndefined();

    const signInSpy = vi
      .spyOn(foundigoService, "signInWithGoogle")
      .mockRejectedValueOnce(new Error("Google Sign-In was cancelled before completion."));

    render(
      <QueryClientProvider client={queryClient}>
        <SignInRequiredNotice context="viewing your submitted reports" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /sign in with google/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /google sign-in was cancelled before completion\./i,
      );
    });
    signInSpy.mockRestore();
  });

  it("renders a Google Sign-In button in the header, transitions to signed-in account state, and supports sign-out", async () => {
    let signedInUser: { email: string; displayName: string } | null = null;
    const getAuthSpy = vi.spyOn(foundigoService, "getAuthSession").mockImplementation(async () => ({
      status: "ready",
      authenticated: Boolean(signedInUser),
      user: signedInUser,
      message: "",
    }));
    const signInSpy = vi.spyOn(foundigoService, "signInWithGoogle").mockImplementation(async () => {
      signedInUser = { email: "campus.student@gmail.com", displayName: "Campus Student" };
      return {
        status: "ready",
        authenticated: true,
        user: signedInUser,
        message: "",
      };
    });
    const signOutSpy = vi.spyOn(foundigoService, "signOut").mockImplementation(async () => {
      signedInUser = null;
    });

    try {
      await renderAppAt("/");

      const signInBtn = await screen.findByRole("button", { name: /sign in with google/i });
      expect(signInBtn).toBeVisible();
      expect(signInBtn).not.toBeDisabled();

      fireEvent.click(signInBtn);

      await waitFor(() => {
        expect(signInSpy).toHaveBeenCalledTimes(1);
        expect(screen.getByText("Campus Student")).toBeInTheDocument();
      });

      const signOutBtn = screen.getByRole("button", { name: /sign out/i });
      expect(signOutBtn).toBeVisible();

      fireEvent.click(signOutBtn);

      await waitFor(() => {
        expect(signOutSpy).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", { name: /sign in with google/i })).toBeInTheDocument();
      });
      expect(screen.queryByText("Campus Student")).not.toBeInTheDocument();
    } finally {
      getAuthSpy.mockRestore();
      signInSpy.mockRestore();
      signOutSpy.mockRestore();
    }
  });
});
