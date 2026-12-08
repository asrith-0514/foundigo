import { describe, expect, it } from "vitest";
import {
  evaluateDeterministicOwnershipAnswer,
  scoreReportPair,
  type MatchableReport,
} from "@/server/matching.server";

const baseLost: MatchableReport = {
  id: "rpt_lost_1",
  type: "lost",
  name: "Cobalt wireless headphones",
  category: "Electronics",
  description: "Sony over-ear headphones with a star sticker on the headband",
  colour: "Cobalt blue",
  characteristics: "Star sticker",
  date: "2026-02-10",
  time: "14:00",
  location: "Library",
  aiAttributes: {
    itemType: "headphones",
    brand: "Sony",
    primaryColour: "blue",
    secondaryColours: ["silver"],
    notableFeatures: ["star sticker"],
    summaryTags: ["wireless", "over-ear"],
  },
};

const baseFound: MatchableReport = {
  id: "rpt_found_1",
  type: "found",
  name: "Blue Sony headphones",
  category: "Electronics",
  description: "Found wireless headphones near second floor desks",
  colour: "Blue",
  characteristics: "Has a small star decal",
  date: "2026-02-11",
  time: "09:30",
  location: "Student center",
  aiAttributes: {
    itemType: "headphones",
    brand: "Sony",
    primaryColour: "blue",
    secondaryColours: [],
    notableFeatures: ["star decal"],
    summaryTags: ["wireless", "headphones"],
  },
};

describe("Matching rules and ownership verification helper", () => {
  it("scores compatible lost and found reports and returns factual evidence", () => {
    const match = scoreReportPair(baseLost, baseFound);
    expect(match).not.toBeNull();
    expect(match?.evidence).toContain("Same category: Electronics");
    expect(match?.evidence).toContain("Nearby campus locations: Library / Student center");
    expect(match?.evidence).toContain("Reported within 2 days");
    expect(match?.evidence.some((e) => e.includes("Matching colour cue"))).toBe(true);
  });

  it("rejects incompatible categories or distant dates", () => {
    expect(scoreReportPair(baseLost, { ...baseFound, category: "Books" })).toBeNull();
    expect(scoreReportPair(baseLost, { ...baseFound, date: "2026-06-01" })).toBeNull();
  });

  it("evaluates private ownership answers deterministically without leaking expected text", () => {
    const pass = evaluateDeterministicOwnershipAnswer(
      "Scratch near charging port and red lanyard inside case",
      "It has a red lanyard inside the case",
    );
    expect(pass.matched).toBe(true);

    const fail = evaluateDeterministicOwnershipAnswer(
      "Scratch near charging port and red lanyard inside case",
      "It is black plastic",
    );
    expect(fail.matched).toBe(false);
    expect(fail.reason).not.toContain("lanyard");
  });
});
