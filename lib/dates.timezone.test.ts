import { describe, expect, it } from "vitest";
import { addDays, dateKeyInZone, dateRange, isDateKey, isValidTimeZone, lastNDays, startOfDayInZone, todayKey } from "./dates";

describe("todayKey in a user's time zone", () => {
  it("India (UTC+5:30) is already on the next day from 18:30 UTC", () => {
    expect(todayKey("Asia/Kolkata", new Date("2026-11-28T18:29:59Z"))).toBe("2026-11-28");
    expect(todayKey("Asia/Kolkata", new Date("2026-11-28T18:30:00Z"))).toBe("2026-11-29");
  });

  it("the UTC bug this fixes: 01:00 in India is still 'yesterday' in UTC", () => {
    const oneAmIst = new Date("2026-11-28T19:30:00Z"); // 29 Nov, 01:00 IST
    expect(todayKey("UTC", oneAmIst)).toBe("2026-11-28");
    expect(todayKey("Asia/Kolkata", oneAmIst)).toBe("2026-11-29");
  });

  it("negative offsets lag behind UTC", () => {
    expect(todayKey("America/Los_Angeles", new Date("2026-11-29T07:59:00Z"))).toBe("2026-11-28");
    expect(todayKey("America/Los_Angeles", new Date("2026-11-29T08:00:00Z"))).toBe("2026-11-29");
  });

  it("crosses month and year boundaries", () => {
    expect(todayKey("Asia/Kolkata", new Date("2026-11-30T19:00:00Z"))).toBe("2026-12-01");
    expect(todayKey("Asia/Kolkata", new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
    expect(todayKey("Pacific/Honolulu", new Date("2027-01-01T05:00:00Z"))).toBe("2026-12-31");
  });

  it("defaults to UTC, and falls back to UTC for unknown zones instead of throwing", () => {
    const t = new Date("2026-11-28T23:00:00Z");
    expect(todayKey(undefined, t)).toBe("2026-11-28");
    expect(todayKey("Not/AZone", t)).toBe("2026-11-28");
  });
});

describe("dateKeyInZone", () => {
  it("puts a timestamp on the user's local day", () => {
    expect(dateKeyInZone("2026-11-27T20:00:00.000Z", "Asia/Kolkata")).toBe("2026-11-28");
    expect(dateKeyInZone("2026-11-27T20:00:00.000Z", "UTC")).toBe("2026-11-27");
    expect(dateKeyInZone(new Date("2026-11-28T03:00:00Z"), "America/New_York")).toBe("2026-11-27");
  });
});

describe("startOfDayInZone (local midnight as an instant)", () => {
  it.each([
    ["2026-11-28", "UTC", "2026-11-28T00:00:00.000Z"],
    ["2026-11-28", "Asia/Kolkata", "2026-11-27T18:30:00.000Z"],
    ["2026-11-28", "America/Los_Angeles", "2026-11-28T08:00:00.000Z"], // PST, UTC−8
    ["2026-07-01", "America/Los_Angeles", "2026-07-01T07:00:00.000Z"], // PDT, UTC−7
    ["2026-01-01", "Pacific/Kiritimati", "2025-12-31T10:00:00.000Z"], // UTC+14
    // DST start days: midnight exists, the jump happens later that night.
    ["2026-03-08", "America/New_York", "2026-03-08T05:00:00.000Z"],
    ["2026-03-29", "Europe/London", "2026-03-29T00:00:00.000Z"],
    ["2026-10-25", "Europe/London", "2026-10-24T23:00:00.000Z"], // still BST at midnight
  ])("%s in %s starts at %s", (key, zone, expected) => {
    expect(startOfDayInZone(key, zone).toISOString()).toBe(expected);
  });

  it("round-trips with dateKeyInZone for every day of a year in several zones", () => {
    for (const zone of ["Asia/Kolkata", "America/New_York", "Europe/London", "Australia/Sydney", "UTC"]) {
      for (let key = "2026-01-01"; key <= "2026-12-31"; key = addDays(key, 1)) {
        const start = startOfDayInZone(key, zone);
        expect(dateKeyInZone(start, zone)).toBe(key);
        expect(dateKeyInZone(new Date(start.getTime() - 1), zone)).toBe(addDays(key, -1));
      }
    }
  });

  it("falls back to UTC for unknown zones", () => {
    expect(startOfDayInZone("2026-11-28", "Not/AZone").toISOString()).toBe("2026-11-28T00:00:00.000Z");
  });
});

describe("isValidTimeZone", () => {
  it.each([
    ["Asia/Kolkata", true],
    ["UTC", true],
    ["America/New_York", true],
    ["Mars/Olympus", false],
    ["", false],
    ["x".repeat(65), false],
    [42, false],
    [null, false],
  ])("%s → %s", (zone, expected) => expect(isValidTimeZone(zone)).toBe(expected));
});

describe("isDateKey", () => {
  it.each([
    ["2026-11-28", true],
    ["2028-02-29", true], // leap day
    ["2026-02-29", false], // not a leap year
    ["2026-13-01", false],
    ["2026-11-31", false],
    ["28-11-2026", false],
    ["2026-11-28T00:00", false],
    [20261128, false],
  ])("%s → %s", (value, expected) => expect(isDateKey(value)).toBe(expected));
});

describe("lastNDays / week ranges", () => {
  it("is inclusive of today", () => {
    expect(lastNDays("2026-11-28", 7)).toEqual({ start: "2026-11-22", end: "2026-11-28" });
    expect(dateRange(...(Object.values(lastNDays("2026-11-28", 7)) as [string, string]))).toHaveLength(7);
  });
  it("crosses a month boundary", () => {
    expect(lastNDays("2026-12-02", 7)).toEqual({ start: "2026-11-26", end: "2026-12-02" });
    expect(addDays("2026-12-02", -6)).toBe("2026-11-26");
  });
});
