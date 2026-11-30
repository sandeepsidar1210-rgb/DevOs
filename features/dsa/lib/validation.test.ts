import { describe, expect, it } from "vitest";
import { fieldErrors } from "@/lib/validation/zod";
import { attemptSchema, DSA_LIMITS, isLoggableDate, logProblemSchema, normalizeTopics, parseProblemDetails } from "./validation";

const valid = {
  platform: "LeetCode",
  title: "  Two Sum ",
  difficulty: "Easy",
  topics: [" Arrays ", "Hash   Map", "arrays", ""],
  url: "https://leetcode.com/problems/two-sum/",
  date: "2026-11-29",
  timeMinutes: 15,
  outcome: "Solved",
};

describe("logProblemSchema", () => {
  it("trims, normalises topics and extracts the slug", () => {
    expect(logProblemSchema.parse(valid)).toEqual({
      platform: "LeetCode",
      title: "Two Sum",
      difficulty: "Easy",
      topics: ["Arrays", "Hash Map"],
      url: "https://leetcode.com/problems/two-sum/",
      urlSlug: "two-sum",
      date: "2026-11-29",
      timeMinutes: 15,
      outcome: "Solved",
    });
  });

  it("treats a missing or empty link as none", () => {
    expect(logProblemSchema.parse({ ...valid, url: "" })).toMatchObject({ url: null, urlSlug: null });
    const noUrl: Record<string, unknown> = { ...valid };
    delete noUrl.url;
    expect(logProblemSchema.parse(noUrl)).toMatchObject({ url: null });
  });

  it.each([
    [{ title: "" }, "title"],
    [{ title: "x".repeat(201) }, "title"],
    [{ platform: "Kattis" }, "platform"],
    [{ difficulty: "Insane" }, "difficulty"],
    [{ topics: Array.from({ length: 11 }, (_, i) => `t${i}`) }, "topics"],
    [{ topics: ["x".repeat(41)] }, "topics.0"],
    [{ topics: "Arrays" }, "topics"],
    [{ url: "https://evil.com/problems/two-sum" }, "url"],
    [{ url: "javascript:alert(1)" }, "url"],
    [{ platform: "Codeforces" }, "url"], // a LeetCode link on a Codeforces problem
    [{ date: "2026-02-30" }, "date"],
    [{ timeMinutes: 1441 }, "timeMinutes"],
    [{ timeMinutes: 2.5 }, "timeMinutes"],
    [{ timeMinutes: "15" }, "timeMinutes"],
    [{ outcome: "Gave up" }, "outcome"],
  ])("rejects %j (field %s)", (patch, field) => {
    const r = logProblemSchema.safeParse({ ...valid, ...patch });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error))).toContain(field);
  });

  it("rejects non-objects from tampered requests", () => {
    for (const bad of [null, "x", 1, []]) expect(logProblemSchema.safeParse(bad).success).toBe(false);
  });
});

describe("parseProblemDetails (editing; platform is fixed)", () => {
  it("checks the link against the problem's stored platform", () => {
    const details = { title: "Two Sum", difficulty: "Easy", topics: [], url: "https://leetcode.com/problems/two-sum/" };
    expect(parseProblemDetails(details, "LeetCode").success).toBe(true);
    expect(parseProblemDetails(details, "HackerRank").success).toBe(false);
  });
});

describe("attemptSchema", () => {
  it("accepts a valid attempt and rejects bad outcomes", () => {
    expect(attemptSchema.parse({ date: "2026-11-29", timeMinutes: 0, outcome: "Not solved" })).toBeTruthy();
    expect(attemptSchema.safeParse({ date: "2026-11-29", timeMinutes: 10, outcome: "SOLVED" }).success).toBe(false);
  });
});

describe("normalizeTopics", () => {
  it("trims, collapses spaces, drops empties, de-duplicates case-insensitively", () => {
    expect(normalizeTopics(["  Two  Pointers ", "two pointers", "", "DP"])).toEqual(["Two Pointers", "DP"]);
  });
});

describe("isLoggableDate", () => {
  it("allows today and the past, not the future or before 2000", () => {
    expect(isLoggableDate("2026-11-29", "2026-11-29")).toBe(true);
    expect(isLoggableDate("2026-11-30", "2026-11-29")).toBe(false);
    expect(isLoggableDate(DSA_LIMITS.earliestDate, "2026-11-29")).toBe(true);
    expect(isLoggableDate("1999-12-31", "2026-11-29")).toBe(false);
  });
});
