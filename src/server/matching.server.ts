import "@tanstack/react-start/server-only";
import type { AiItemAttributes } from "./gemini.server";

export interface MatchableReport {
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
  aiAttributes: AiItemAttributes | null;
}

export interface DeterministicCandidate {
  lostId: string;
  foundId: string;
  score: number;
  evidence: string[];
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "near",
  "from",
  "that",
  "this",
  "have",
  "left",
  "lost",
  "found",
  "item",
  "campus",
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function intersect(a: Set<string>, b: Set<string>): string[] {
  const shared: string[] = [];
  for (const token of a) {
    if (b.has(token)) shared.push(token);
  }
  return shared;
}

const ADJACENT_LOCATIONS: Record<string, readonly string[]> = {
  Library: ["Student center", "Lecture halls"],
  "Student center": ["Library", "Cafeteria"],
  Cafeteria: ["Student center", "Sports complex"],
  "Sports complex": ["Cafeteria"],
  "Lecture halls": ["Library"],
  Other: [],
};

export function scoreReportPair(
  lost: MatchableReport,
  found: MatchableReport,
): DeterministicCandidate | null {
  if (lost.type !== "lost" || found.type !== "found") return null;

  const categoryMatches =
    lost.category === found.category ||
    lost.category === "Personal items" ||
    found.category === "Personal items";
  if (!categoryMatches) return null;

  const lostTime = Date.parse(`${lost.date}T00:00:00Z`);
  const foundTime = Date.parse(`${found.date}T00:00:00Z`);
  const daysDiff = Math.abs(foundTime - lostTime) / (24 * 60 * 60 * 1000);
  // Found item reported much earlier than lost item or >45 days apart is unlikely
  if (Number.isFinite(daysDiff) && (foundTime < lostTime - 2 * 86400_000 || daysDiff > 45)) {
    return null;
  }

  let score = 0;
  const evidence: string[] = [];

  if (lost.category === found.category) {
    score += 0.25;
    evidence.push(`Same category: ${lost.category}`);
  } else {
    score += 0.1;
  }

  if (lost.location === found.location) {
    score += 0.2;
    evidence.push(`Same campus location: ${lost.location}`);
  } else if (ADJACENT_LOCATIONS[lost.location]?.includes(found.location)) {
    score += 0.1;
    evidence.push(`Nearby campus locations: ${lost.location} / ${found.location}`);
  }

  if (daysDiff <= 2) {
    score += 0.2;
    evidence.push("Reported within 2 days");
  } else if (daysDiff <= 14) {
    score += 0.1;
    evidence.push("Reported within 2 weeks");
  }

  const lostColours = tokenize(
    [
      lost.colour,
      lost.aiAttributes?.primaryColour ?? "",
      ...(lost.aiAttributes?.secondaryColours ?? []),
    ].join(" "),
  );
  const foundColours = tokenize(
    [
      found.colour,
      found.aiAttributes?.primaryColour ?? "",
      ...(found.aiAttributes?.secondaryColours ?? []),
    ].join(" "),
  );
  const sharedColours = intersect(lostColours, foundColours);
  if (sharedColours.length > 0) {
    score += 0.15;
    evidence.push(`Matching colour cue: ${sharedColours.slice(0, 2).join(", ")}`);
  }

  const lostTokens = tokenize(
    [
      lost.name,
      lost.description,
      lost.characteristics,
      ...(lost.aiAttributes?.notableFeatures ?? []),
      ...(lost.aiAttributes?.summaryTags ?? []),
    ].join(" "),
  );
  const foundTokens = tokenize(
    [
      found.name,
      found.description,
      found.characteristics,
      ...(found.aiAttributes?.notableFeatures ?? []),
      ...(found.aiAttributes?.summaryTags ?? []),
    ].join(" "),
  );
  const sharedTokens = intersect(lostTokens, foundTokens);
  if (sharedTokens.length > 0) {
    score += Math.min(0.25, sharedTokens.length * 0.08);
    evidence.push(`Shared details: ${sharedTokens.slice(0, 4).join(", ")}`);
  }

  if (score < 0.35 || evidence.length < 2) {
    return null;
  }

  return {
    lostId: lost.id,
    foundId: found.id,
    score: Number(score.toFixed(3)),
    evidence,
  };
}

export function evaluateDeterministicOwnershipAnswer(
  expectedPrivateDetails: string,
  candidateAnswer: string,
): { matched: boolean; reason: string } {
  const expectedTokens = tokenize(expectedPrivateDetails);
  const answerTokens = tokenize(candidateAnswer);
  if (expectedTokens.size === 0 || answerTokens.size === 0) {
    return { matched: false, reason: "Answer did not contain verifiable identifying details." };
  }
  const shared = intersect(expectedTokens, answerTokens);
  const ratio = shared.length / Math.min(expectedTokens.size, 4);
  if (shared.length >= 2 || ratio >= 0.5) {
    return {
      matched: true,
      reason: "Provided details align with private identifying information.",
    };
  }
  return {
    matched: false,
    reason: "Provided details did not sufficiently match the private report clues.",
  };
}
