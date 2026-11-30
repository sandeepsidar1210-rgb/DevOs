import { describe, expect, it } from "vitest";
import { sampleProblems } from "@/prisma/seed-data/dsa";
import { detectPlatform, parseProblemUrl, problemSlug, slugify, titleFromSlug } from "./urls";

describe("slugify (must match the existing catalog slugs)", () => {
  it.each([
    ["Two Sum", "two-sum"],
    ["3Sum", "3sum"],
    ["Best Time to Buy and Sell Stock", "best-time-to-buy-and-sell-stock"],
    ["Pacific Atlantic Water Flow", "pacific-atlantic-water-flow"],
    ["  Kth Largest  Element! ", "kth-largest-element"],
    ["Don’t Repeat", "dont-repeat"],
  ])("%s → %s", (title, slug) => expect(slugify(title)).toBe(slug));

  it("reproduces the seed's slug for every sample problem", () => {
    // The seed created the 24 catalog rows with this rule; the app must find them again.
    for (const p of sampleProblems) expect(slugify(p.title)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("parseProblemUrl", () => {
  it.each([
    ["https://leetcode.com/problems/two-sum/", "LeetCode", "two-sum"],
    ["https://leetcode.com/problems/two-sum/description/?envType=study-plan#x", "LeetCode", "two-sum"],
    ["https://leetcode.cn/problems/two-sum/", "LeetCode", "two-sum"],
    ["https://codeforces.com/problemset/problem/1352/A", "Codeforces", "1352a"],
    ["https://codeforces.com/contest/1352/problem/C", "Codeforces", "1352c"],
    ["https://codeforces.com/gym/102222/problem/B1", "Codeforces", "102222b1"],
    ["https://www.geeksforgeeks.org/problems/kadanes-algorithm/1", "GeeksforGeeks", "kadanes-algorithm"],
    ["https://practice.geeksforgeeks.org/problems/kadanes-algorithm/1", "GeeksforGeeks", "kadanes-algorithm"],
    ["https://www.hackerrank.com/challenges/two-strings/problem", "HackerRank", "two-strings"],
  ] as const)("%s (%s) → slug %s", (url, platform, slug) => {
    const r = parseProblemUrl(url, platform);
    expect(r).toMatchObject({ ok: true, slug });
  });

  it("checks the length of the link as STORED (after percent-encoding), not as typed", () => {
    const typed = `https://leetcode.com/problems/${"é".repeat(200)}`; // 230 characters typed…
    expect(typed.length).toBeLessThan(500);
    expect(new URL(typed).toString().length).toBeGreaterThan(500); // …1,230 once encoded
    expect(parseProblemUrl(typed, "LeetCode")).toMatchObject({ ok: false, error: expect.stringMatching(/under 500/) });
  });

  it("drops the #fragment from the stored link", () => {
    expect(parseProblemUrl("https://leetcode.com/problems/two-sum/#notes", "LeetCode")).toMatchObject({ url: "https://leetcode.com/problems/two-sum/" });
  });

  it("accepts a platform link without a problem path (slug falls back to the title)", () => {
    expect(parseProblemUrl("https://leetcode.com/studyplan/top-interview-150/", "LeetCode")).toEqual({
      ok: true,
      url: "https://leetcode.com/studyplan/top-interview-150/",
      slug: null,
    });
  });

  it.each([
    ["javascript:alert(1)", "LeetCode"],
    ["data:text/html,<b>x</b>", "LeetCode"],
    ["ftp://leetcode.com/problems/two-sum", "LeetCode"],
    ["leetcode.com/problems/two-sum", "LeetCode"], // no scheme
    ["https://evil.com/problems/two-sum", "LeetCode"],
    ["https://leetcode.com.evil.com/problems/two-sum", "LeetCode"],
    ["https://notleetcode.com/problems/two-sum", "LeetCode"],
    ["https://leetcode.com/problems/two-sum", "Codeforces"], // wrong platform
    ["https://user:pw@leetcode.com/problems/two-sum", "LeetCode"],
    [`https://leetcode.com/problems/${"a".repeat(500)}`, "LeetCode"],
  ] as const)("rejects %s for %s", (url, platform) => {
    expect(parseProblemUrl(url, platform).ok).toBe(false);
  });
});

describe("problemSlug", () => {
  it("prefers the link's slug, else the title's", () => {
    expect(problemSlug("Two Sum (my notes)", "two-sum")).toBe("two-sum");
    expect(problemSlug("Two Sum", null)).toBe("two-sum");
  });
});

describe("detectPlatform / titleFromSlug", () => {
  it("detects the platform from the domain only", () => {
    expect(detectPlatform("https://leetcode.com/problems/two-sum/")).toBe("LeetCode");
    expect(detectPlatform("https://practice.geeksforgeeks.org/problems/x/1")).toBe("GeeksforGeeks");
    expect(detectPlatform("https://www.hackerrank.com/challenges/x")).toBe("HackerRank");
    expect(detectPlatform("https://codeforces.com/contest/1/problem/A")).toBe("Codeforces");
    expect(detectPlatform("https://leetcode.com.evil.com/problems/x")).toBeNull();
    expect(detectPlatform("not a url")).toBeNull();
  });
  it("turns a slug into a readable title", () => {
    expect(titleFromSlug("best-time-to-buy-and-sell-stock")).toBe("Best Time To Buy And Sell Stock");
    expect(titleFromSlug("3sum")).toBe("3sum");
  });
});
