import "@tanstack/react-start/server-only";
import { createHash, randomUUID } from "node:crypto";
import type { PublicMatch } from "@/lib/foundigo";
import { getServerEnv, isFirebaseAdminConfigured, isGeminiConfigured } from "./env.server";
import { ApiError, jsonError, jsonOk } from "./errors.server";
import { geminiAiService, type AiService } from "./gemini.server";
import { evaluateDeterministicOwnershipAnswer, scoreReportPair } from "./matching.server";
import {
  firestoreRepository,
  toPublicItem,
  type FoundigoRepository,
  type MatchRecord,
  type PrivateReportRecord,
  type PublicReportRecord,
} from "./repositories.server";
import {
  assertSameOrigin,
  buildAuthSessionCookie,
  buildClearAuthSessionCookie,
  firebaseAuthVerifier,
  readOptionalAuthSession,
  requireAuthSession,
  SESSION_MAX_AGE_MS,
  validateDecodedGoogleToken,
  type AuthVerifier,
  type DecodedFirebaseTokenLike,
} from "./session.server";
import { firebaseStorageService, type StorageService } from "./storage.server";
import {
  authSessionCreateSchema,
  createReportSchema,
  parseZodBody,
  recoveryConfirmSchema,
  uploadUrlRequestSchema,
  verifyAnswerSchema,
} from "./validation.server";

export interface HandlerDeps {
  repo: FoundigoRepository;
  storage: StorageService;
  ai: AiService;
  auth: AuthVerifier;
}

const defaultDeps: HandlerDeps = {
  repo: firestoreRepository,
  storage: firebaseStorageService,
  ai: geminiAiService,
  auth: firebaseAuthVerifier,
};

function requireFirebaseConfigured(deps?: Partial<HandlerDeps>): void {
  // Allow isolated repository/storage/auth tests when explicit deps are injected
  if (deps?.repo || deps?.auth) return;
  if (!isFirebaseAdminConfigured()) {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "Campus backend storage is not configured on this server yet.",
    );
  }
}

function getClientIpRateKey(request: Request): string {
  const rawIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";
  return createHash("sha256").update(`ip:${rawIp}`).digest("hex").slice(0, 32);
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Expected application/json request body.");
  }
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "Malformed JSON request body.");
  }
}

export async function handleHealth(): Promise<Response> {
  const env = getServerEnv();
  return jsonOk({
    status: "ok",
    services: {
      firebase: isFirebaseAdminConfigured(env),
      gemini: isGeminiConfigured(env),
    },
  });
}

export async function handleGetAuthSession(
  request: Request,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const { session, staleCookie } = await readOptionalAuthSession(request, deps.auth);
    if (!session) {
      return jsonOk(
        { authenticated: false, user: null },
        {
          status: 200,
          ...(staleCookie ? { headers: { "Set-Cookie": buildClearAuthSessionCookie() } } : {}),
        },
      );
    }

    return jsonOk({
      authenticated: true,
      user: {
        email: session.email,
        displayName: session.displayName,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleCreateAuthSession(
  request: Request,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    assertSameOrigin(request);
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    await deps.repo.consumeRateLimit({
      key: `auth:${getClientIpRateKey(request)}`,
      maxRequests: 20,
      windowMs: 10 * 60 * 1000,
    });

    const raw = await readJsonBody(request);
    const { idToken } = parseZodBody(authSessionCreateSchema, raw);

    let decoded: DecodedFirebaseTokenLike;
    try {
      decoded = await deps.auth.verifyIdToken(idToken);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        401,
        "UNAUTHORIZED",
        "Invalid or expired Google sign-in token. Please try signing in again.",
      );
    }

    const session = validateDecodedGoogleToken(decoded, { requireRecentAuth: true });

    let sessionCookie: string;
    try {
      sessionCookie = await deps.auth.createSessionCookie(idToken, SESSION_MAX_AGE_MS);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        401,
        "UNAUTHORIZED",
        "Could not create authentication session cookie. Please sign in again.",
      );
    }

    return jsonOk(
      {
        authenticated: true,
        user: {
          email: session.email,
          displayName: session.displayName,
        },
      },
      {
        status: 200,
        headers: {
          "Set-Cookie": buildAuthSessionCookie(sessionCookie),
        },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleLogout(
  request: Request,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    assertSameOrigin(request);
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const { session } = await readOptionalAuthSession(request, deps.auth);
    if (session) {
      await deps.auth.revokeRefreshTokens(session.uid).catch(() => {});
    }

    return jsonOk(
      { authenticated: false, user: null },
      {
        status: 200,
        headers: {
          "Set-Cookie": buildClearAuthSessionCookie(),
        },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleCreateUploadUrl(
  request: Request,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    assertSameOrigin(request);
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const session = await requireAuthSession(request, deps.auth);
    await deps.repo.consumeRateLimit({
      key: `upload:${session.ownerKey}`,
      maxRequests: 15,
      windowMs: 10 * 60 * 1000,
    });

    const raw = await readJsonBody(request);
    const input = parseZodBody(uploadUrlRequestSchema, raw);
    const signed = await deps.storage.createSignedUpload({
      ownerKey: session.ownerKey,
      contentType: input.contentType,
    });

    return jsonOk(signed, { status: 200 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleListReports(
  request: Request,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") ?? "public";

    if (scope === "mine") {
      const session = await requireAuthSession(request, deps.auth);
      const owned = await deps.repo.listReportsByOwner(session.ownerKey);
      return jsonOk({ reports: owned.map(toPublicItem) });
    }

    const reports = await deps.repo.listPublicReports(100);
    return jsonOk({
      reports: reports.filter((r) => r.status !== "recovered").map(toPublicItem),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleCreateReport(
  request: Request,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    assertSameOrigin(request);
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const session = await requireAuthSession(request, deps.auth);
    await deps.repo.consumeRateLimit({
      key: `report:${session.ownerKey}`,
      maxRequests: 10,
      windowMs: 10 * 60 * 1000,
    });

    const existingOwned = await deps.repo.listReportsByOwner(session.ownerKey);
    if (existingOwned.length >= 25) {
      throw new ApiError(429, "RATE_LIMITED", "Maximum report limit reached for this account.");
    }

    const raw = await readJsonBody(request);
    const input = parseZodBody(createReportSchema, raw);

    if (input.imageObjectPath && !input.imageMime) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "imageMime is required when imageObjectPath is provided.",
      );
    }

    let verifiedImageBytes: Uint8Array | undefined;
    let verifiedImageSize: number | null = null;
    if (input.imageObjectPath && input.imageMime) {
      const verified = await deps.storage.verifyUploadedImage({
        objectPath: input.imageObjectPath,
        expectedOwnerKey: session.ownerKey,
        declaredMime: input.imageMime,
      });
      verifiedImageBytes = verified.bytes;
      verifiedImageSize = verified.size;
    }

    const aiAttributes = await deps.ai.extractAttributes({
      name: input.name,
      category: input.category,
      description: input.description,
      colour: input.colour,
      characteristics: input.characteristics,
      ...(verifiedImageBytes && input.imageMime
        ? { imageBytes: verifiedImageBytes, imageMime: input.imageMime }
        : {}),
    });

    const reportId = `rpt_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    const nowMs = Date.now();

    const publicRecord: PublicReportRecord = {
      id: reportId,
      type: input.type,
      name: input.name,
      category: input.category,
      description: input.description,
      colour: input.colour,
      characteristics: input.characteristics,
      date: input.date,
      time: input.time,
      location: input.location,
      hasImage: Boolean(input.imageObjectPath),
      status: "open",
      aiAttributes,
      createdAtMs: nowMs,
    };

    const privateRecord: PrivateReportRecord = {
      reportId,
      ownerKey: session.ownerKey,
      privateDetails: input.privateDetails,
      imageObjectPath: input.imageObjectPath ?? null,
      imageMime: input.imageMime ?? null,
      imageBytes: verifiedImageSize,
    };

    try {
      await deps.repo.createReportWithPrivate(publicRecord, privateRecord);
    } catch (persistError) {
      if (input.imageObjectPath) {
        await deps.storage.deleteObject(input.imageObjectPath).catch(() => {});
      }
      throw persistError;
    }

    await deps.repo.createNotification({
      id: `ntf_${randomUUID().slice(0, 12)}`,
      recipientOwnerKey: session.ownerKey,
      kind: "report_created",
      relatedId: reportId,
      message: `Your ${input.type} report for "${input.name}" was saved.`,
      createdAtMs: nowMs,
    });

    const oppositeType = input.type === "lost" ? "found" : "lost";
    const candidates = await deps.repo.listOpenOppositeReports(oppositeType, 100);
    let matchesCreated = 0;

    const candidatePairs: Array<{
      lostReport: PublicReportRecord;
      foundReport: PublicReportRecord;
      lostOwnerKey: string;
      foundOwnerKey: string;
      deterministic: NonNullable<ReturnType<typeof scoreReportPair>>;
    }> = [];

    for (const candidate of candidates) {
      const lostReport = input.type === "lost" ? publicRecord : candidate;
      const foundReport = input.type === "found" ? publicRecord : candidate;
      const deterministic = scoreReportPair(lostReport, foundReport);
      if (!deterministic) continue;

      const candidatePriv = await deps.repo.getPrivateReportById(candidate.id);
      if (!candidatePriv) continue;

      const lostOwnerKey = input.type === "lost" ? session.ownerKey : candidatePriv.ownerKey;
      const foundOwnerKey = input.type === "found" ? session.ownerKey : candidatePriv.ownerKey;
      // Do not match a user's report against their own session report
      if (lostOwnerKey === foundOwnerKey) continue;

      candidatePairs.push({
        lostReport,
        foundReport,
        lostOwnerKey,
        foundOwnerKey,
        deterministic,
      });
    }

    candidatePairs.sort((a, b) => b.deterministic.score - a.deterministic.score);

    for (const [index, pair] of candidatePairs.entries()) {
      const { lostReport, foundReport, lostOwnerKey, foundOwnerKey, deterministic } = pair;
      const aiAssessment =
        index < 5
          ? await deps.ai.assessMatch({
              lost: {
                name: lostReport.name,
                category: lostReport.category,
                description: lostReport.description,
                colour: lostReport.colour,
                characteristics: lostReport.characteristics,
              },
              found: {
                name: foundReport.name,
                category: foundReport.category,
                description: foundReport.description,
                colour: foundReport.colour,
                characteristics: foundReport.characteristics,
              },
            })
          : null;

      const mergedEvidence = Array.from(
        new Set([...deterministic.evidence, ...(aiAssessment?.evidence ?? [])]),
      ).slice(0, 6);

      const matchId = `mch_${lostReport.id.slice(4, 14)}_${foundReport.id.slice(4, 14)}`;
      const matchRecord: MatchRecord = {
        id: matchId,
        lostId: lostReport.id,
        foundId: foundReport.id,
        lostOwnerKey,
        foundOwnerKey,
        evidence: mergedEvidence,
        score: deterministic.score,
        status: "potential",
        attemptsLeft: 3,
        claimantConfirmed: false,
        finderConfirmed: false,
        createdAtMs: nowMs,
      };

      const created = await deps.repo.createMatchIfAbsent(matchRecord);
      if (created) {
        matchesCreated += 1;
        await Promise.all([
          deps.repo.createNotification({
            id: `ntf_${randomUUID().slice(0, 12)}`,
            recipientOwnerKey: lostOwnerKey,
            kind: "match_found",
            relatedId: matchId,
            message: `A potential match was found for "${lostReport.name}".`,
            createdAtMs: nowMs,
          }),
          deps.repo.createNotification({
            id: `ntf_${randomUUID().slice(0, 12)}`,
            recipientOwnerKey: foundOwnerKey,
            kind: "match_found",
            relatedId: matchId,
            message: `A potential owner report matched "${foundReport.name}".`,
            createdAtMs: nowMs,
          }),
        ]);
      }
    }

    return jsonOk(
      {
        report: toPublicItem(publicRecord),
        matchesCreated,
      },
      {
        status: 201,
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleGetReportById(
  request: Request,
  id: string,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const report = await deps.repo.getPublicReportById(id);
    if (!report) {
      throw new ApiError(404, "NOT_FOUND", "Report not found.");
    }

    const { session } = await readOptionalAuthSession(request, deps.auth);
    const priv = session ? await deps.repo.getPrivateReportById(id) : null;
    const isOwner = Boolean(session && priv && priv.ownerKey === session.ownerKey);

    let relatedMatchId: string | null = null;
    if (isOwner && session) {
      const ownerMatches = await deps.repo.listMatchesForOwner(session.ownerKey);
      const linked = ownerMatches.filter((m) => m.lostId === id || m.foundId === id);
      const preferred =
        linked.find((m) => m.status === "verified" || m.status === "recovered") ?? linked[0];
      relatedMatchId = preferred?.id ?? null;
    }

    return jsonOk({
      report: toPublicItem(report),
      isOwner,
      relatedMatchId,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleGetReportImage(
  request: Request,
  id: string,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const session = await requireAuthSession(request, deps.auth);

    const [pub, priv] = await Promise.all([
      deps.repo.getPublicReportById(id),
      deps.repo.getPrivateReportById(id),
    ]);
    if (!pub || !priv || !priv.imageObjectPath) {
      throw new ApiError(404, "NOT_FOUND", "Image not found.");
    }

    const isOwner = priv.ownerKey === session.ownerKey;
    let isVerifiedCounterpart = false;
    if (!isOwner && pub.category !== "Documents") {
      const ownerMatches = await deps.repo.listMatchesForOwner(session.ownerKey);
      isVerifiedCounterpart = ownerMatches.some(
        (m) =>
          (m.lostId === id || m.foundId === id) &&
          (m.status === "verified" || m.status === "recovered"),
      );
    }

    if (!isOwner && !isVerifiedCounterpart) {
      throw new ApiError(404, "NOT_FOUND", "Image not found.");
    }

    const signedUrl = await deps.storage.createSignedDownloadUrl({
      objectPath: priv.imageObjectPath,
      mime: priv.imageMime,
    });
    if (!signedUrl) {
      throw new ApiError(404, "NOT_FOUND", "Image not found.");
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: signedUrl,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleListMatches(
  request: Request,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const session = await requireAuthSession(request, deps.auth);

    const matches = await deps.repo.listMatchesForOwner(session.ownerKey);
    const presented: Array<
      PublicMatch & {
        status: string;
        attemptsLeft: number;
        viewerRole: "claimant" | "finder";
        claimantConfirmed: boolean;
        finderConfirmed: boolean;
      }
    > = [];

    for (const m of matches.slice(0, 50)) {
      const [lost, found] = await Promise.all([
        deps.repo.getPublicReportById(m.lostId),
        deps.repo.getPublicReportById(m.foundId),
      ]);
      if (!lost || !found) continue;

      presented.push({
        id: m.id,
        lost: toPublicItem(lost),
        found: toPublicItem(found),
        evidence: [...m.evidence],
        status: m.status,
        attemptsLeft: m.attemptsLeft,
        viewerRole: m.lostOwnerKey === session.ownerKey ? "claimant" : "finder",
        claimantConfirmed: Boolean(m.claimantConfirmed),
        finderConfirmed: Boolean(m.finderConfirmed),
      });
    }

    return jsonOk({ matches: presented });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleGetMatchVerification(
  request: Request,
  matchId: string,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const session = await requireAuthSession(request, deps.auth);

    const match = await deps.repo.getMatchById(matchId);
    if (
      !match ||
      (match.lostOwnerKey !== session.ownerKey && match.foundOwnerKey !== session.ownerKey)
    ) {
      throw new ApiError(404, "NOT_FOUND", "Match not found.");
    }

    const foundReport = await deps.repo.getPublicReportById(match.foundId);

    return jsonOk({
      matchId: match.id,
      status: match.status,
      attemptsLeft: match.attemptsLeft,
      viewerRole: match.lostOwnerKey === session.ownerKey ? "claimant" : "finder",
      claimantConfirmed: Boolean(match.claimantConfirmed),
      finderConfirmed: Boolean(match.finderConfirmed),
      prompt: `Describe a private identifying detail about "${foundReport?.name ?? "this item"}" that only the real owner would know.`,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleSubmitMatchVerification(
  request: Request,
  matchId: string,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    assertSameOrigin(request);
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const session = await requireAuthSession(request, deps.auth);
    await deps.repo.consumeRateLimit({
      key: `verify:${session.ownerKey}:${matchId}`,
      maxRequests: 6,
      windowMs: 10 * 60 * 1000,
    });

    const raw = await readJsonBody(request);
    const { answer } = parseZodBody(verifyAnswerSchema, raw);

    const nowMs = Date.now();
    const result = await deps.repo.submitVerificationAttemptTransaction({
      matchId,
      claimantKey: session.ownerKey,
      candidateAnswer: answer,
      evaluate: evaluateDeterministicOwnershipAnswer,
      nowMs,
    });

    if (result.matched && !result.alreadyVerified) {
      await Promise.all([
        deps.repo.createNotification({
          id: `ntf_${randomUUID().slice(0, 12)}`,
          recipientOwnerKey: result.lostOwnerKey,
          kind: "verification_passed",
          relatedId: matchId,
          message: "Ownership verification succeeded. You may proceed to safe campus handover.",
          createdAtMs: nowMs,
        }),
        deps.repo.createNotification({
          id: `ntf_${randomUUID().slice(0, 12)}`,
          recipientOwnerKey: result.foundOwnerKey,
          kind: "verification_passed",
          relatedId: matchId,
          message: "The claimant passed ownership verification for a matched item.",
          createdAtMs: nowMs,
        }),
      ]);
    }

    const message = result.alreadyVerified
      ? "Ownership has already been verified for this match."
      : result.matched
        ? "Ownership details verified. You may proceed to safe campus handover."
        : result.status === "locked"
          ? "Verification attempts exhausted. This match is now locked."
          : "Submitted details did not match the private report record.";

    return jsonOk({
      matched: result.matched,
      status: result.status,
      attemptsLeft: result.attemptsLeft,
      message,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function handleConfirmMatchRecovery(
  request: Request,
  matchId: string,
  partialDeps?: Partial<HandlerDeps>,
): Promise<Response> {
  try {
    assertSameOrigin(request);
    requireFirebaseConfigured(partialDeps);
    const deps = { ...defaultDeps, ...partialDeps };

    const session = await requireAuthSession(request, deps.auth);
    await deps.repo.consumeRateLimit({
      key: `recover:${session.ownerKey}:${matchId}`,
      maxRequests: 10,
      windowMs: 10 * 60 * 1000,
    });

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    let note: string | undefined;
    if (
      contentLength > 0 ||
      (request.headers.get("content-type") ?? "").includes("application/json")
    ) {
      const raw = await readJsonBody(request);
      note = parseZodBody(recoveryConfirmSchema, raw).note;
    }

    const nowMs = Date.now();
    const res = await deps.repo.confirmRecoveryParticipant({
      matchId,
      actorKey: session.ownerKey,
      ...(note ? { note } : {}),
      nowMs,
    });

    if (res.justRecovered) {
      await Promise.all([
        deps.repo.createNotification({
          id: `ntf_${randomUUID().slice(0, 12)}`,
          recipientOwnerKey: res.lostOwnerKey,
          kind: "recovery_confirmed",
          relatedId: matchId,
          message: "Recovery confirmed by both parties. Thank you for using FOUNDIGO.",
          createdAtMs: nowMs,
        }),
        deps.repo.createNotification({
          id: `ntf_${randomUUID().slice(0, 12)}`,
          recipientOwnerKey: res.foundOwnerKey,
          kind: "recovery_confirmed",
          relatedId: matchId,
          message: "Recovery confirmed by both parties. Good karma unlocked!",
          createdAtMs: nowMs,
        }),
      ]);
    } else {
      const otherParty =
        session.ownerKey === res.lostOwnerKey ? res.foundOwnerKey : res.lostOwnerKey;
      await deps.repo.createNotification({
        id: `ntf_${randomUUID().slice(0, 12)}`,
        recipientOwnerKey: otherParty,
        kind: "recovery_confirmed",
        relatedId: matchId,
        message: "The other party confirmed handover and is awaiting your confirmation.",
        createdAtMs: nowMs,
      });
    }

    return jsonOk({
      status: res.status,
      claimantConfirmed: res.claimantConfirmed,
      finderConfirmed: res.finderConfirmed,
      message: res.justRecovered
        ? "Both parties confirmed recovery. Match and reports are now marked recovered."
        : "Your recovery confirmation has been recorded. Waiting for the other party to confirm handover.",
    });
  } catch (error) {
    return jsonError(error);
  }
}
