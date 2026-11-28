import { describe, expect, it } from "vitest";
import { fieldErrors } from "@/lib/validation/zod";
import { DEFAULT_PREFERENCES, preferencesFormSchema, resolvePreferences, toPreferences } from "./preferences";

const valid = {
  timeZone: "Asia/Kolkata",
  targetCodingHours: 20,
  targetDsaProblems: 15,
  targetTasksShipped: 8,
  targetLearningSessions: 3,
};

describe("preferencesFormSchema", () => {
  it("accepts valid input and converts hours to minutes", () => {
    const parsed = preferencesFormSchema.parse({ ...valid, targetCodingHours: 12.5 });
    expect(toPreferences(parsed)).toEqual({
      timeZone: "Asia/Kolkata",
      targetCodingMinutes: 750,
      targetDsaProblems: 15,
      targetTasksShipped: 8,
      targetLearningSessions: 3,
    });
  });

  it("rejects unknown time zones", () => {
    const r = preferencesFormSchema.safeParse({ ...valid, timeZone: "Mars/Olympus" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).timeZone).toMatch(/valid time zone/);
  });

  it.each([
    ["targetCodingHours", -1],
    ["targetCodingHours", 169],
    ["targetCodingHours", 1.25],
    ["targetDsaProblems", 501],
    ["targetDsaProblems", 2.5],
    ["targetLearningSessions", 8],
    ["targetTasksShipped", -3],
  ])("rejects %s = %s (mirrors the database CHECK constraints)", (field, value) => {
    const r = preferencesFormSchema.safeParse({ ...valid, [field]: value });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error))).toContain(field);
  });

  it("rejects wrong types from tampered requests", () => {
    expect(preferencesFormSchema.safeParse({ ...valid, targetDsaProblems: "15" }).success).toBe(false);
    expect(preferencesFormSchema.safeParse({ ...valid, timeZone: 7 }).success).toBe(false);
    expect(preferencesFormSchema.safeParse(null).success).toBe(false);
  });
});

describe("resolvePreferences", () => {
  it("uses defaults when the user has no settings row", () => {
    expect(resolvePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(resolvePreferences(undefined).timeZone).toBe("UTC");
  });
  it("merges a stored row over defaults", () => {
    expect(resolvePreferences({ timeZone: "Asia/Kolkata", targetDsaProblems: 20 })).toMatchObject({
      timeZone: "Asia/Kolkata",
      targetDsaProblems: 20,
      targetCodingMinutes: 1200,
    });
  });
  it("falls back to UTC if a stored zone is no longer valid", () => {
    expect(resolvePreferences({ timeZone: "Removed/Zone" }).timeZone).toBe("UTC");
  });
  it("defaults equal the pre-M5 hard-coded dashboard targets", () => {
    expect(DEFAULT_PREFERENCES).toMatchObject({ targetCodingMinutes: 1200, targetDsaProblems: 15, targetTasksShipped: 8, targetLearningSessions: 3 });
  });
});
