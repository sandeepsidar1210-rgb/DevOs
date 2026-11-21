import { describe, expect, it } from "vitest";
import { completionRate, formatChange, percentChange } from "./compare";

describe("percentChange", () => {
  it("computes rounded change", () => {
    expect(percentChange(110, 100)).toBe(10);
    expect(percentChange(75, 100)).toBe(-25);
  });
  it("returns null without a baseline", () => expect(percentChange(5, 0)).toBeNull());
});

describe("formatChange", () => {
  it.each([
    [12, "+12%"],
    [-8, "-8%"],
    [0, "0%"],
    [null, "—"],
  ])("%s → %s", (input, expected) => expect(formatChange(input)).toBe(expected));
});

describe("completionRate", () => {
  it("rounds and guards against zero goals", () => {
    expect(completionRate(12, 16)).toBe(75);
    expect(completionRate(0, 0)).toBe(0);
  });
});
