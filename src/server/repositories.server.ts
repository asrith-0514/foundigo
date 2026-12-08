import "@tanstack/react-start/server-only";
import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import type { PublicItem } from "@/lib/foundigo";
import { ApiError } from "./errors.server";
import { getFirestoreDb } from "./firebase.server";
import type { AiItemAttributes } from "./gemini.server";
import type { AllowedUploadMime } from "./validation.server";

export type ReportLifecycleStatus = "open" | "matched" | "recovered";
export type MatchLifecycleStatus = "potential" | "verified" | "locked" | "recovered";

export interface PublicReportRecord {
  id: string;
  type: "lost" | "found";
  name: string;
  category: string;
  description: string;
  colour: string;
  characteristics: string;
  date: string;
  time: string;
  location: string;
  hasImage: boolean;
  status: ReportLifecycleStatus;
  aiAttributes: AiItemAttributes | null;
  createdAtMs: number;
}

export interface PrivateReportRecord {
  reportId: string;
  ownerKey: string;
  privateDetails: string;
  imageObjectPath: string | null;
  imageMime: AllowedUploadMime | null;
  imageBytes: number | null;
}

export interface MatchRecord {
  id: string;
  lostId: string;
  foundId: string;
  lostOwnerKey: string;
  foundOwnerKey: string;
  evidence: string[];
  score: number;
  status: MatchLifecycleStatus;
  attemptsLeft: number;
  claimantConfirmed?: boolean;
  finderConfirmed?: boolean;
  createdAtMs: number;
}

export interface VerificationAttemptRecord {
  id: string;
  matchId: string;
  claimantKey: string;
  matched: boolean;
  reason: string;
  createdAtMs: number;
}

export interface NotificationRecord {
  id: string;
  recipientOwnerKey: string;
  kind: "report_created" | "match_found" | "verification_passed" | "recovery_confirmed";
  relatedId: string;
  message: string;
  createdAtMs: number;
}

export interface FoundigoRepository {
  consumeRateLimit(params: {
    key: string;
    maxRequests: number;
    windowMs: number;
    nowMs?: number;
  }): Promise<void>;
  createReportWithPrivate(pub: PublicReportRecord, priv: PrivateReportRecord): Promise<void>;
  listPublicReports(limit?: number): Promise<PublicReportRecord[]>;
  listReportsByOwner(ownerKey: string): Promise<PublicReportRecord[]>;
  getPublicReportById(id: string): Promise<PublicReportRecord | null>;
  getPrivateReportById(id: string): Promise<PrivateReportRecord | null>;
  listOpenOppositeReports(type: "lost" | "found", limit?: number): Promise<PublicReportRecord[]>;
  createMatchIfAbsent(match: MatchRecord): Promise<boolean>;
  listMatchesForOwner(ownerKey: string): Promise<MatchRecord[]>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  submitVerificationAttemptTransaction(params: {
    matchId: string;
    claimantKey: string;
    candidateAnswer: string;
    evaluate: (expected: string, answer: string) => { matched: boolean; reason: string };
    nowMs: number;
  }): Promise<{
    matched: boolean;
    alreadyVerified: boolean;
    status: MatchLifecycleStatus;
    attemptsLeft: number;
    lostOwnerKey: string;
    foundOwnerKey: string;
  }>;
  confirmRecoveryParticipant(params: {
    matchId: string;
    actorKey: string;
    note?: string;
    nowMs: number;
  }): Promise<{
    status: MatchLifecycleStatus;
    claimantConfirmed: boolean;
    finderConfirmed: boolean;
    lostOwnerKey: string;
    foundOwnerKey: string;
    justRecovered: boolean;
  }>;
  createNotification(notification: NotificationRecord): Promise<void>;
}

export function toPublicItem(record: PublicReportRecord): PublicItem {
  return {
    id: record.id,
    name: record.name,
    category: record.category,
    type: record.type,
    date: record.date,
    location: record.location,
    ...(record.hasImage ? { imageUrl: `/api/reports/${record.id}/image` } : {}),
    status: record.status,
  };
}

const REPORTS_COLLECTION = "reports";
const PRIVATE_COLLECTION = "report_private";
const MATCHES_COLLECTION = "matches";
const VERIFICATIONS_COLLECTION = "verifications";
const NOTIFICATIONS_COLLECTION = "notifications";
const IMAGE_CLAIMS_COLLECTION = "image_claims";
const RATE_LIMITS_COLLECTION = "rate_limits";

function sha256DocId(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export const firestoreRepository: FoundigoRepository = {
  async consumeRateLimit({ key, maxRequests, windowMs, nowMs = Date.now() }) {
    const db = getFirestoreDb();
    const ref = db.collection(RATE_LIMITS_COLLECTION).doc(sha256DocId(key));
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists
        ? (snap.data() as { count?: number; resetAtMs?: number })
        : undefined;
      if (!data || typeof data.resetAtMs !== "number" || data.resetAtMs <= nowMs) {
        tx.set(ref, {
          count: 1,
          resetAtMs: nowMs + windowMs,
          updatedAt: FieldValue.serverTimestamp(),
        });
        return;
      }
      const nextCount = (typeof data.count === "number" ? data.count : 0) + 1;
      if (nextCount > maxRequests) {
        throw new ApiError(
          429,
          "RATE_LIMITED",
          "Too many requests. Please slow down and try again.",
        );
      }
      tx.set(
        ref,
        {
          count: nextCount,
          resetAtMs: data.resetAtMs,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });
  },

  async createReportWithPrivate(pub, priv) {
    const db = getFirestoreDb();
    await db.runTransaction(async (tx) => {
      if (priv.imageObjectPath) {
        const claimRef = db
          .collection(IMAGE_CLAIMS_COLLECTION)
          .doc(sha256DocId(priv.imageObjectPath));
        const claimSnap = await tx.get(claimRef);
        if (claimSnap.exists) {
          throw new ApiError(
            409,
            "CONFLICT",
            "This uploaded image has already been attached to another report.",
          );
        }
        tx.set(claimRef, {
          reportId: pub.id,
          ownerKey: priv.ownerKey,
          objectPath: priv.imageObjectPath,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      tx.set(db.collection(REPORTS_COLLECTION).doc(pub.id), {
        ...pub,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(db.collection(PRIVATE_COLLECTION).doc(priv.reportId), {
        ...priv,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
  },

  async listPublicReports(limit = 100) {
    const db = getFirestoreDb();
    const snap = await db
      .collection(REPORTS_COLLECTION)
      .where("status", "in", ["open", "matched"])
      .orderBy("createdAtMs", "desc")
      .limit(limit)
      .get();
    return snap.docs.map((d) => d.data() as PublicReportRecord);
  },

  async listReportsByOwner(ownerKey) {
    const db = getFirestoreDb();
    const privSnap = await db
      .collection(PRIVATE_COLLECTION)
      .where("ownerKey", "==", ownerKey)
      .get();
    const ids = privSnap.docs.map((d) => d.id);
    if (ids.length === 0) return [];
    const docs = await Promise.all(
      ids.map((id) => db.collection(REPORTS_COLLECTION).doc(id).get()),
    );
    return docs
      .filter((d) => d.exists)
      .map((d) => d.data() as PublicReportRecord)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  },

  async getPublicReportById(id) {
    const db = getFirestoreDb();
    const doc = await db.collection(REPORTS_COLLECTION).doc(id).get();
    return doc.exists ? (doc.data() as PublicReportRecord) : null;
  },

  async getPrivateReportById(id) {
    const db = getFirestoreDb();
    const doc = await db.collection(PRIVATE_COLLECTION).doc(id).get();
    return doc.exists ? (doc.data() as PrivateReportRecord) : null;
  },

  async listOpenOppositeReports(type, limit = 100) {
    const db = getFirestoreDb();
    const snap = await db
      .collection(REPORTS_COLLECTION)
      .where("type", "==", type)
      .where("status", "in", ["open", "matched"])
      .orderBy("createdAtMs", "desc")
      .limit(limit)
      .get();
    return snap.docs.map((d) => d.data() as PublicReportRecord);
  },

  async createMatchIfAbsent(match) {
    const db = getFirestoreDb();
    const ref = db.collection(MATCHES_COLLECTION).doc(match.id);
    try {
      await ref.create({
        ...match,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    } catch {
      return false;
    }
  },

  async listMatchesForOwner(ownerKey) {
    const db = getFirestoreDb();
    const [lostSnap, foundSnap] = await Promise.all([
      db.collection(MATCHES_COLLECTION).where("lostOwnerKey", "==", ownerKey).get(),
      db.collection(MATCHES_COLLECTION).where("foundOwnerKey", "==", ownerKey).get(),
    ]);
    const byId = new Map<string, MatchRecord>();
    for (const d of [...lostSnap.docs, ...foundSnap.docs]) {
      const m = d.data() as MatchRecord;
      byId.set(m.id, m);
    }
    return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  },

  async getMatchById(id) {
    const db = getFirestoreDb();
    const doc = await db.collection(MATCHES_COLLECTION).doc(id).get();
    return doc.exists ? (doc.data() as MatchRecord) : null;
  },

  async submitVerificationAttemptTransaction({
    matchId,
    claimantKey,
    candidateAnswer,
    evaluate,
    nowMs,
  }) {
    const db = getFirestoreDb();
    const matchRef = db.collection(MATCHES_COLLECTION).doc(matchId);
    return db.runTransaction(async (tx) => {
      const matchSnap = await tx.get(matchRef);
      if (!matchSnap.exists) {
        throw new ApiError(404, "NOT_FOUND", "Match not found.");
      }
      const match = matchSnap.data() as MatchRecord;
      if (match.lostOwnerKey !== claimantKey) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Only the lost-item reporter can verify ownership for this match.",
        );
      }
      if (match.status === "verified" || match.status === "recovered") {
        return {
          matched: true,
          alreadyVerified: true,
          status: match.status,
          attemptsLeft: match.attemptsLeft,
          lostOwnerKey: match.lostOwnerKey,
          foundOwnerKey: match.foundOwnerKey,
        };
      }
      if (match.status === "locked" || match.attemptsLeft <= 0) {
        throw new ApiError(409, "CONFLICT", "Verification attempts exhausted for this match.");
      }

      const foundPrivSnap = await tx.get(db.collection(PRIVATE_COLLECTION).doc(match.foundId));
      const foundPriv = foundPrivSnap.exists ? (foundPrivSnap.data() as PrivateReportRecord) : null;
      const expectedPrivate = foundPriv?.privateDetails.trim() ?? "";
      if (expectedPrivate.length < 5) {
        throw new ApiError(
          409,
          "CONFLICT",
          "This found report does not have verifiable private identifying details.",
        );
      }

      const result = evaluate(expectedPrivate, candidateAnswer);
      const nextAttemptsLeft = result.matched
        ? match.attemptsLeft
        : Math.max(0, match.attemptsLeft - 1);
      const nextStatus: MatchLifecycleStatus = result.matched
        ? "verified"
        : nextAttemptsLeft === 0
          ? "locked"
          : "potential";

      const attemptId = crypto.randomUUID();
      tx.set(db.collection(VERIFICATIONS_COLLECTION).doc(attemptId), {
        id: attemptId,
        matchId: match.id,
        claimantKey,
        matched: result.matched,
        reason: result.matched ? "Matched private record" : "Did not match private record",
        createdAtMs: nowMs,
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(matchRef, {
        status: nextStatus,
        attemptsLeft: nextAttemptsLeft,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return {
        matched: result.matched,
        alreadyVerified: false,
        status: nextStatus,
        attemptsLeft: nextAttemptsLeft,
        lostOwnerKey: match.lostOwnerKey,
        foundOwnerKey: match.foundOwnerKey,
      };
    });
  },

  async confirmRecoveryParticipant({ matchId, actorKey, note, nowMs }) {
    const db = getFirestoreDb();
    const matchRef = db.collection(MATCHES_COLLECTION).doc(matchId);
    return db.runTransaction(async (tx) => {
      const matchSnap = await tx.get(matchRef);
      if (!matchSnap.exists) {
        throw new ApiError(404, "NOT_FOUND", "Match not found.");
      }
      const match = matchSnap.data() as MatchRecord;
      const isClaimant = match.lostOwnerKey === actorKey;
      const isFinder = match.foundOwnerKey === actorKey;
      if (!isClaimant && !isFinder) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "You are not authorized to confirm recovery for this match.",
        );
      }
      if (match.status === "recovered") {
        throw new ApiError(409, "CONFLICT", "This match has already been marked as recovered.");
      }
      if (match.status !== "verified") {
        throw new ApiError(
          409,
          "CONFLICT",
          "Ownership verification must succeed before recovery can be confirmed.",
        );
      }
      const alreadyConfirmed = isClaimant
        ? Boolean(match.claimantConfirmed)
        : Boolean(match.finderConfirmed);
      if (alreadyConfirmed) {
        throw new ApiError(409, "CONFLICT", "You have already confirmed recovery for this match.");
      }

      const claimantConfirmed = isClaimant ? true : Boolean(match.claimantConfirmed);
      const finderConfirmed = isFinder ? true : Boolean(match.finderConfirmed);
      const justRecovered = claimantConfirmed && finderConfirmed;
      const nextStatus: MatchLifecycleStatus = justRecovered ? "recovered" : "verified";

      tx.update(matchRef, {
        claimantConfirmed,
        finderConfirmed,
        status: nextStatus,
        ...(note ? { [isClaimant ? "claimantRecoveryNote" : "finderRecoveryNote"]: note } : {}),
        ...(justRecovered
          ? {
              recoveredAtMs: nowMs,
              recoveredAt: FieldValue.serverTimestamp(),
            }
          : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (justRecovered) {
        tx.update(db.collection(REPORTS_COLLECTION).doc(match.lostId), {
          status: "recovered",
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(db.collection(REPORTS_COLLECTION).doc(match.foundId), {
          status: "recovered",
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      return {
        status: nextStatus,
        claimantConfirmed,
        finderConfirmed,
        lostOwnerKey: match.lostOwnerKey,
        foundOwnerKey: match.foundOwnerKey,
        justRecovered,
      };
    });
  },

  async createNotification(notification) {
    const db = getFirestoreDb();
    await db
      .collection(NOTIFICATIONS_COLLECTION)
      .doc(notification.id)
      .set({
        ...notification,
        createdAt: FieldValue.serverTimestamp(),
      });
  },
};
