import { describe, expect, it } from "vitest";
import { ApiError } from "@/server/errors.server";
import type { AiService } from "@/server/gemini.server";
import {
  handleConfirmMatchRecovery,
  handleCreateAuthSession,
  handleCreateReport,
  handleCreateUploadUrl,
  handleGetMatchVerification,
  handleGetReportById,
  handleGetReportImage,
  handleListMatches,
  handleListReports,
  handleSubmitMatchVerification,
  type HandlerDeps,
} from "@/server/handlers.server";
import type {
  FoundigoRepository,
  MatchLifecycleStatus,
  MatchRecord,
  NotificationRecord,
  PrivateReportRecord,
  PublicReportRecord,
} from "@/server/repositories.server";
import type { AuthVerifier, DecodedFirebaseTokenLike } from "@/server/session.server";
import type { StorageService } from "@/server/storage.server";
import { validateImageBytes } from "@/server/validation.server";

function createTestHarness() {
  const publicReports = new Map<string, PublicReportRecord>();
  const privateReports = new Map<string, PrivateReportRecord>();
  const matches = new Map<string, MatchRecord>();
  const claimedImagePaths = new Set<string>();
  const rateBuckets = new Map<string, { count: number; resetAtMs: number }>();
  const notifications: NotificationRecord[] = [];
  const storedObjects = new Map<string, { bytes: Uint8Array; mime: "image/png" }>();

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
      if (priv.imageObjectPath) {
        if (claimedImagePaths.has(priv.imageObjectPath)) {
          throw new ApiError(
            409,
            "CONFLICT",
            "This uploaded image has already been attached to another report.",
          );
        }
        claimedImagePaths.add(priv.imageObjectPath);
      }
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
    async submitVerificationAttemptTransaction({
      matchId,
      claimantKey,
      candidateAnswer,
      evaluate,
    }) {
      const m = matches.get(matchId);
      if (!m) throw new ApiError(404, "NOT_FOUND", "Match not found.");
      if (m.lostOwnerKey !== claimantKey) {
        throw new ApiError(403, "FORBIDDEN", "Only the lost-item reporter can verify ownership.");
      }
      if (m.status === "verified" || m.status === "recovered") {
        return {
          matched: true,
          alreadyVerified: true,
          status: m.status,
          attemptsLeft: m.attemptsLeft,
          lostOwnerKey: m.lostOwnerKey,
          foundOwnerKey: m.foundOwnerKey,
        };
      }
      if (m.status === "locked" || m.attemptsLeft <= 0) {
        throw new ApiError(409, "CONFLICT", "Verification attempts exhausted for this match.");
      }
      const foundPriv = privateReports.get(m.foundId);
      const expected = foundPriv?.privateDetails.trim() ?? "";
      if (expected.length < 5) {
        throw new ApiError(409, "CONFLICT", "Missing verifiable private details.");
      }
      const result = evaluate(expected, candidateAnswer);
      const nextAttemptsLeft = result.matched ? m.attemptsLeft : Math.max(0, m.attemptsLeft - 1);
      const nextStatus: MatchLifecycleStatus = result.matched
        ? "verified"
        : nextAttemptsLeft === 0
          ? "locked"
          : "potential";
      m.status = nextStatus;
      m.attemptsLeft = nextAttemptsLeft;
      return {
        matched: result.matched,
        alreadyVerified: false,
        status: nextStatus,
        attemptsLeft: nextAttemptsLeft,
        lostOwnerKey: m.lostOwnerKey,
        foundOwnerKey: m.foundOwnerKey,
      };
    },
    async confirmRecoveryParticipant({ matchId, actorKey }) {
      const m = matches.get(matchId);
      if (!m) throw new ApiError(404, "NOT_FOUND", "Match not found.");
      const isClaimant = m.lostOwnerKey === actorKey;
      const isFinder = m.foundOwnerKey === actorKey;
      if (!isClaimant && !isFinder) {
        throw new ApiError(403, "FORBIDDEN", "Forbidden.");
      }
      if (m.status === "recovered") {
        throw new ApiError(409, "CONFLICT", "Already recovered.");
      }
      if (m.status !== "verified") {
        throw new ApiError(409, "CONFLICT", "Must be verified first.");
      }
      const already = isClaimant ? Boolean(m.claimantConfirmed) : Boolean(m.finderConfirmed);
      if (already) {
        throw new ApiError(409, "CONFLICT", "Already confirmed by this participant.");
      }
      if (isClaimant) m.claimantConfirmed = true;
      if (isFinder) m.finderConfirmed = true;
      const justRecovered = Boolean(m.claimantConfirmed && m.finderConfirmed);
      if (justRecovered) {
        m.status = "recovered";
        const lost = publicReports.get(m.lostId);
        if (lost) lost.status = "recovered";
        const found = publicReports.get(m.foundId);
        if (found) found.status = "recovered";
      }
      return {
        status: m.status,
        claimantConfirmed: Boolean(m.claimantConfirmed),
        finderConfirmed: Boolean(m.finderConfirmed),
        lostOwnerKey: m.lostOwnerKey,
        foundOwnerKey: m.foundOwnerKey,
        justRecovered,
      };
    },
    async createNotification(n) {
      notifications.push(n);
    },
  };

  const storage: StorageService = {
    async createSignedUpload({ ownerKey }) {
      const objectPath = `uploads/${ownerKey.slice(0, 16)}/00000000-0000-4000-8000-000000000001.png`;
      return {
        uploadUrl: `https://storage.example.test/${objectPath}`,
        objectPath,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        maxBytes: 5 * 1024 * 1024,
        requiredHeaders: { "x-goog-content-length-range": "1,5242880" },
      };
    },
    async verifyUploadedImage({ objectPath, expectedOwnerKey, declaredMime }) {
      if (!objectPath.startsWith(`uploads/${expectedOwnerKey.slice(0, 16)}/`)) {
        throw new Error("forbidden");
      }
      const obj = storedObjects.get(objectPath);
      if (!obj) throw new Error("missing");
      validateImageBytes(obj.bytes, declaredMime);
      return { bytes: obj.bytes, mime: declaredMime, size: obj.bytes.byteLength };
    },
    async createSignedDownloadUrl({ objectPath }) {
      if (!storedObjects.has(objectPath)) return null;
      return `https://signed-download.example.test/${objectPath}?X-Goog-Expires=60`;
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

  const sessions = new Map<string, DecodedFirebaseTokenLike>();
  const revokedUids = new Set<string>();
  const auth: AuthVerifier = {
    async verifyIdToken(idToken) {
      // Expected format in isolated test harness: "tok_<uid>"
      if (!idToken.startsWith("tok_")) throw new Error("Invalid ID token");
      const uid = idToken.slice(4);
      if (revokedUids.has(uid)) throw new Error("Revoked");
      return {
        uid,
        email: `${uid}@gmail.com`,
        email_verified: true,
        name: `User ${uid}`,
        auth_time: Math.floor(Date.now() / 1000),
        firebase: { sign_in_provider: "google.com" },
      };
    },
    async createSessionCookie(idToken, expiresInMs) {
      const uid = idToken.slice(4);
      const cookieVal = `sess_${uid}_${sessions.size + 1}`;
      sessions.set(cookieVal, {
        uid,
        email: `${uid}@gmail.com`,
        email_verified: true,
        name: `User ${uid}`,
        auth_time: Math.floor(Date.now() / 1000),
        exp: Math.floor((Date.now() + expiresInMs) / 1000),
        firebase: { sign_in_provider: "google.com" },
      });
      return cookieVal;
    },
    async verifySessionCookie(sessionCookie) {
      const record = sessions.get(sessionCookie);
      if (!record || revokedUids.has(record.uid)) {
        throw new Error("Invalid session cookie");
      }
      return record;
    },
    async revokeRefreshTokens(uid) {
      revokedUids.add(uid);
    },
  };

  const deps: HandlerDeps = { repo, storage, ai, auth };
  return { deps, storedObjects, notifications };
}

async function signInTestUser(deps: HandlerDeps, uid: string): Promise<string> {
  const res = await handleCreateAuthSession(
    new Request("http://localhost:8080/api/auth/session", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:8080" },
      body: JSON.stringify({ idToken: `tok_${uid}0000000000000000` }),
    }),
    deps,
  );
  expect(res.status).toBe(200);
  return cookieHeaderFromSetCookie(res.headers.get("set-cookie"));
}

function cookieHeaderFromSetCookie(setCookie: string | null): string {
  return (setCookie ?? "").split(";")[0] ?? "";
}

describe("Server API handlers end-to-end flow (isolated repository)", () => {
  it("executes report upload, public/private separation, matching, verification, and recovery", async () => {
    const { deps, storedObjects, notifications } = createTestHarness();
    const finderCookie = await signInTestUser(deps, "finder_u1");
    expect(finderCookie).toContain("foundigo_session=");
    const claimantCookie = await signInTestUser(deps, "claimant_u2");

    // 1. Finder requests signed upload URL and uploads a valid PNG
    const uploadReq = new Request("http://localhost:8080/api/reports/upload-url", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:8080",
        cookie: finderCookie,
      },
      body: JSON.stringify({
        fileName: "earbuds.png",
        contentType: "image/png",
        sizeBytes: 128,
      }),
    });
    const uploadRes = await handleCreateUploadUrl(uploadReq, deps);
    expect(uploadRes.status).toBe(200);
    const uploadBody = (await uploadRes.json()) as { objectPath: string };

    // Simulate direct client PUT to private storage
    storedObjects.set(uploadBody.objectPath, {
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]),
      mime: "image/png",
    });

    // 2. Finder creates found report with privateDetails
    const secretProof = "Engraved initials R.K. inside charging lid";
    const foundRes = await handleCreateReport(
      new Request("http://localhost:8080/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: finderCookie,
        },
        body: JSON.stringify({
          type: "found",
          name: "Violet wireless earbuds",
          category: "Electronics",
          description: "Found wireless earbuds charging case near central desks",
          colour: "Violet",
          characteristics: "Matte finish",
          date: "2026-02-14",
          time: "11:00",
          location: "Library",
          privateDetails: secretProof,
          imageObjectPath: uploadBody.objectPath,
          imageMime: "image/png",
          imageBytes: 12,
        }),
      }),
      deps,
    );
    expect(foundRes.status).toBe(201);
    const foundJson = (await foundRes.json()) as { report: { id: string; imageUrl?: string } };
    expect(foundJson.report.imageUrl).toBe(`/api/reports/${foundJson.report.id}/image`);

    // 3. Public feed never exposes privateDetails or ownerKey
    const publicFeedRes = await handleListReports(
      new Request("http://localhost:8080/api/reports?scope=public"),
      deps,
    );
    const publicFeedText = await publicFeedRes.text();
    expect(publicFeedText).toContain("Violet wireless earbuds");
    expect(publicFeedText).not.toContain(secretProof);
    expect(publicFeedText).not.toContain("ownerKey");

    // 4. Unauthenticated user cannot view private image before matching
    const unauthImgRes = await handleGetReportImage(
      new Request(`http://localhost:8080/api/reports/${foundJson.report.id}/image`),
      foundJson.report.id,
      deps,
    );
    expect(unauthImgRes.status).toBe(401);

    // 5. Claimant creates matching lost report -> match is created
    const lostRes = await handleCreateReport(
      new Request("http://localhost:8080/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: claimantCookie,
        },
        body: JSON.stringify({
          type: "lost",
          name: "Violet earbuds case",
          category: "Electronics",
          description: "Lost wireless earbuds charging case at the library",
          colour: "Violet",
          date: "2026-02-14",
          location: "Library",
        }),
      }),
      deps,
    );
    expect(lostRes.status).toBe(201);
    const lostJson = (await lostRes.json()) as { matchesCreated: number };
    expect(lostJson.matchesCreated).toBe(1);

    // 6. Claimant lists matches and retrieves verification prompt (without secretProof!)
    const matchesRes = await handleListMatches(
      new Request("http://localhost:8080/api/matches", { headers: { cookie: claimantCookie } }),
      deps,
    );
    const matchesBody = (await matchesRes.json()) as {
      matches: Array<{ id: string; evidence: string[]; status: string }>;
    };
    expect(matchesBody.matches).toHaveLength(1);
    const matchId = matchesBody.matches[0]!.id;

    // Matched claimant CANNOT view counterpart image BEFORE verification
    const unverifiedImgRes = await handleGetReportImage(
      new Request(`http://localhost:8080/api/reports/${foundJson.report.id}/image`, {
        headers: { cookie: claimantCookie },
      }),
      foundJson.report.id,
      deps,
    );
    expect(unverifiedImgRes.status).toBe(404);

    const verifPromptRes = await handleGetMatchVerification(
      new Request(`http://localhost:8080/api/matches/${matchId}/verification`, {
        headers: { cookie: claimantCookie },
      }),
      matchId,
      deps,
    );
    const verifPromptText = await verifPromptRes.text();
    expect(verifPromptText).not.toContain("R.K.");

    // 7. Recovery cannot be confirmed before verification
    const earlyRecoveryRes = await handleConfirmMatchRecovery(
      new Request(`http://localhost:8080/api/matches/${matchId}/recovery`, {
        method: "POST",
        headers: { origin: "http://localhost:8080", cookie: claimantCookie },
      }),
      matchId,
      deps,
    );
    expect(earlyRecoveryRes.status).toBe(409);

    // 8. Finder cannot submit verification answer (403)
    const finderVerifyRes = await handleSubmitMatchVerification(
      new Request(`http://localhost:8080/api/matches/${matchId}/verification`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: finderCookie,
        },
        body: JSON.stringify({ answer: "R.K. engraved inside lid" }),
      }),
      matchId,
      deps,
    );
    expect(finderVerifyRes.status).toBe(403);

    // 9. Claimant submits wrong answer, then correct answer
    const wrongRes = await handleSubmitMatchVerification(
      new Request(`http://localhost:8080/api/matches/${matchId}/verification`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: claimantCookie,
        },
        body: JSON.stringify({ answer: "Blue sticker on bottom" }),
      }),
      matchId,
      deps,
    );
    const wrongJson = (await wrongRes.json()) as { matched: boolean; attemptsLeft: number };
    expect(wrongJson.matched).toBe(false);
    expect(wrongJson.attemptsLeft).toBe(2);

    const rightRes = await handleSubmitMatchVerification(
      new Request(`http://localhost:8080/api/matches/${matchId}/verification`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: claimantCookie,
        },
        body: JSON.stringify({ answer: "Initials R.K. engraved inside charging lid" }),
      }),
      matchId,
      deps,
    );
    const rightJson = (await rightRes.json()) as { matched: boolean; status: string };
    expect(rightJson.matched).toBe(true);
    expect(rightJson.status).toBe("verified");

    // Matched claimant may now access short-lived signed image download URL AFTER verification
    const verifiedImgRes = await handleGetReportImage(
      new Request(`http://localhost:8080/api/reports/${foundJson.report.id}/image`, {
        headers: { cookie: claimantCookie },
      }),
      foundJson.report.id,
      deps,
    );
    expect(verifiedImgRes.status).toBe(302);
    expect(verifiedImgRes.headers.get("location")).toContain(
      "https://signed-download.example.test/",
    );

    // 10. Dual-party recovery confirmation: claimant alone keeps status verified; finder completes recovery
    const claimantRecoveryRes = await handleConfirmMatchRecovery(
      new Request(`http://localhost:8080/api/matches/${matchId}/recovery`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: claimantCookie,
        },
        body: JSON.stringify({ note: "Met at Library desk" }),
      }),
      matchId,
      deps,
    );
    expect(claimantRecoveryRes.status).toBe(200);
    const claimantRecoveryJson = (await claimantRecoveryRes.json()) as {
      status: string;
      claimantConfirmed: boolean;
      finderConfirmed: boolean;
    };
    expect(claimantRecoveryJson.status).toBe("verified");
    expect(claimantRecoveryJson.claimantConfirmed).toBe(true);
    expect(claimantRecoveryJson.finderConfirmed).toBe(false);

    const finderRecoveryRes = await handleConfirmMatchRecovery(
      new Request(`http://localhost:8080/api/matches/${matchId}/recovery`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: finderCookie,
        },
        body: JSON.stringify({ note: "Handed over at Library desk" }),
      }),
      matchId,
      deps,
    );
    expect(finderRecoveryRes.status).toBe(200);
    const finderRecoveryJson = (await finderRecoveryRes.json()) as {
      status: string;
      claimantConfirmed: boolean;
      finderConfirmed: boolean;
    };
    expect(finderRecoveryJson.status).toBe("recovered");
    expect(finderRecoveryJson.claimantConfirmed).toBe(true);
    expect(finderRecoveryJson.finderConfirmed).toBe(true);

    const detailRes = await handleGetReportById(
      new Request(`http://localhost:8080/api/reports/${foundJson.report.id}`, {
        headers: { cookie: finderCookie },
      }),
      foundJson.report.id,
      deps,
    );
    const detailJson = (await detailRes.json()) as {
      report: { status: string };
      isOwner: boolean;
      relatedMatchId: string | null;
    };
    expect(detailJson.report.status).toBe("recovered");
    expect(detailJson.isOwner).toBe(true);
    expect(detailJson.relatedMatchId).toBe(matchId);
    expect(notifications.length).toBeGreaterThanOrEqual(5);
  });

  it("blocks counterpart access to Documents images even after verification", async () => {
    const { deps, storedObjects } = createTestHarness();
    const finderCookie = await signInTestUser(deps, "doc_finder");
    const claimantCookie = await signInTestUser(deps, "doc_claimant");
    const uploadRes = await handleCreateUploadUrl(
      new Request("http://localhost:8080/api/reports/upload-url", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: finderCookie,
        },
        body: JSON.stringify({ fileName: "card.png", contentType: "image/png", sizeBytes: 12 }),
      }),
      deps,
    );
    const { objectPath } = (await uploadRes.json()) as { objectPath: string };
    storedObjects.set(objectPath, {
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]),
      mime: "image/png",
    });

    const docFoundRes = await handleCreateReport(
      new Request("http://localhost:8080/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: finderCookie,
        },
        body: JSON.stringify({
          type: "found",
          name: "Campus student card",
          category: "Documents",
          description: "Found student document card near cafeteria entrance",
          date: "2026-02-14",
          location: "Cafeteria",
          privateDetails: "Name starts with S",
          imageObjectPath: objectPath,
          imageMime: "image/png",
          imageBytes: 12,
        }),
      }),
      deps,
    );
    const docFound = (await docFoundRes.json()) as { report: { id: string } };

    const lostDocRes = await handleCreateReport(
      new Request("http://localhost:8080/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: claimantCookie,
        },
        body: JSON.stringify({
          type: "lost",
          name: "Student document card",
          category: "Documents",
          description: "Lost my student card near cafeteria entrance",
          date: "2026-02-14",
          location: "Cafeteria",
        }),
      }),
      deps,
    );
    expect(lostDocRes.status).toBe(201);

    const matchesRes = await handleListMatches(
      new Request("http://localhost:8080/api/matches", { headers: { cookie: claimantCookie } }),
      deps,
    );
    const { matches: docMatches } = (await matchesRes.json()) as {
      matches: Array<{ id: string }>;
    };
    const docMatchId = docMatches[0]!.id;

    // Even after passing verification, Documents images must NEVER be shown to counterpart
    const verifyDocRes = await handleSubmitMatchVerification(
      new Request(`http://localhost:8080/api/matches/${docMatchId}/verification`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:8080",
          cookie: claimantCookie,
        },
        body: JSON.stringify({ answer: "Name starts with S" }),
      }),
      docMatchId,
      deps,
    );
    expect(verifyDocRes.status).toBe(200);

    const counterpartDocImg = await handleGetReportImage(
      new Request(`http://localhost:8080/api/reports/${docFound.report.id}/image`, {
        headers: { cookie: claimantCookie },
      }),
      docFound.report.id,
      deps,
    );
    expect(counterpartDocImg.status).toBe(404);
  });
});
