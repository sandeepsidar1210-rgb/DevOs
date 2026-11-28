import { describe, expect, it } from "vitest";
import { runtimeTimeZones, timeZoneLabel, timeZoneOptions } from "./time-zones";

describe("timeZoneOptions", () => {
  it("modernises legacy names, adds UTC first and sorts", () => {
    expect(timeZoneOptions(["Europe/Kiev", "Asia/Calcutta", "America/New_York"])).toEqual([
      "UTC",
      "America/New_York",
      "Asia/Kolkata",
      "Europe/Kyiv",
    ]);
  });

  it("always includes the saved and browser zones, ignoring invalid ones", () => {
    const options = timeZoneOptions(["America/New_York"], ["Asia/Calcutta", "Mars/Olympus", null, undefined]);
    expect(options).toContain("Asia/Calcutta");
    expect(options).not.toContain("Mars/Olympus");
  });

  it("works with this runtime's real list", () => {
    const options = timeZoneOptions(runtimeTimeZones());
    expect(options[0]).toBe("UTC");
    expect(options).toContain("Asia/Kolkata");
    expect(options.length).toBeGreaterThan(300);
    expect(new Set(options).size).toBe(options.length);
  });
});

describe("timeZoneLabel", () => {
  it("shows the current UTC offset", () => {
    expect(timeZoneLabel("Asia/Kolkata", new Date("2026-11-28T00:00:00Z"))).toBe("Asia/Kolkata (UTC+05:30)");
    expect(timeZoneLabel("UTC")).toBe("UTC");
    expect(timeZoneLabel("Europe/London", new Date("2026-01-15T00:00:00Z"))).toBe("Europe/London (UTC)");
    expect(timeZoneLabel("America/Los_Angeles", new Date("2026-07-01T00:00:00Z"))).toBe("America/Los Angeles (UTC-07:00)");
  });
});
