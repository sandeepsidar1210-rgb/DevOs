import { describe, expect, it } from "vitest";
import { addDays, dateRange, fromDateKey, toDateKey, todayKey } from "./dates";
import { enumMap } from "./enum-map";

describe("date keys", () => {
  it("round-trips through a UTC-midnight Date", () => {
    expect(toDateKey(fromDateKey("2026-11-21"))).toBe("2026-11-21");
    expect(fromDateKey("2026-11-21").toISOString()).toBe("2026-11-21T00:00:00.000Z");
  });
  it("uses UTC for today", () => {
    expect(todayKey("UTC", new Date("2026-11-21T23:30:00Z"))).toBe("2026-11-21");
    expect(todayKey(undefined, new Date("2026-11-21T23:30:00Z"))).toBe("2026-11-21");
  });
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });
  it("builds inclusive ranges", () => {
    expect(dateRange("2026-11-19", "2026-11-21")).toEqual(["2026-11-19", "2026-11-20", "2026-11-21"]);
    expect(dateRange("2026-11-21", "2026-11-20")).toEqual([]);
  });
});

describe("enumMap", () => {
  const status = enumMap({ PLANNING: "Planning", IN_PROGRESS: "In progress" } as const);
  it("maps both ways", () => {
    expect(status.toUi("IN_PROGRESS")).toBe("In progress");
    expect(status.toDb("Planning")).toBe("PLANNING");
  });
  it("throws on unknown labels (e.g. tampered input)", () => {
    expect(() => status.toDb("Done" as never)).toThrow(/unknown label/);
  });
  it("rejects duplicate labels at definition time", () => {
    expect(() => enumMap({ A: "x", B: "x" })).toThrow(/duplicate/);
  });
});
