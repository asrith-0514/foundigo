import { describe, it, expect } from "vitest";
import { emptyDraft, validateStep, validateImage, foundigoService } from "@/lib/foundigo";
describe("FOUNDIGO report rules", () => {
  it("requires a lost or found report type", () => {
    expect(validateStep(0, emptyDraft)).toBeTruthy();
    expect(validateStep(0, { ...emptyDraft, type: "lost" })).toBeNull();
  });
  it("requires item name, category and description", () => {
    expect(
      validateStep(2, { ...emptyDraft, name: "Headphones", category: "Electronics" }),
    ).toBeTruthy();
    expect(
      validateStep(2, {
        ...emptyDraft,
        name: "Headphones",
        category: "Electronics",
        description: "Blue headphones",
      }),
    ).toBeNull();
  });
  it("requires date and campus location", () => {
    expect(validateStep(3, { ...emptyDraft, date: "2026-01-01" })).toBeTruthy();
    expect(validateStep(3, { ...emptyDraft, date: "2026-01-01", location: "Library" })).toBeNull();
  });
  it("rejects future item dates", () => {
    expect(
      validateStep(3, { ...emptyDraft, date: "2999-01-01", location: "Library" }),
    ).toBeTruthy();
  });
  it("allows images only in JPG, PNG or WebP format", () => {
    expect(validateImage({ type: "application/pdf", size: 10 })).toBeTruthy();
    expect(validateImage({ type: "image/png", size: 10 })).toBeNull();
  });
  it("rejects image files above 5 MB", () => {
    expect(validateImage({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 })).toBeTruthy();
    expect(validateImage({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toBeNull();
  });
  it("never substitutes fake student reports or matches", async () => {
    expect(await foundigoService.getFeed()).toMatchObject({
      status: "unavailable",
      items: [],
      matches: [],
    });
  });
  it("cannot report submission success without the existing backend", async () => {
    await expect(foundigoService.submitReport()).rejects.toThrow("Your report has not been saved.");
  });
});
