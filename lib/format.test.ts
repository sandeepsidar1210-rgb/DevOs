import { describe, expect, it } from "vitest";
import { daysBetween, formatMinutes, formatRelativeDay, formatShortDate, formatWeekday, isWithinLastDays } from "./format";

describe("formatMinutes", () => {
  it("formats minutes only", () => expect(formatMinutes(45)).toBe("45m"));
  it("formats whole hours without minutes", () => expect(formatMinutes(120)).toBe("2h"));
  it("formats hours and minutes", () => expect(formatMinutes(135)).toBe("2h 15m"));
  it("rounds fractional minutes", () => expect(formatMinutes(159.6)).toBe("2h 40m"));
  it("handles zero", () => expect(formatMinutes(0)).toBe("0m"));
});

describe("daysBetween / isWithinLastDays", () => {
  it("counts calendar days and ignores time of day", () => {
    expect(daysBetween("2026-11-20T23:59:00Z", "2026-11-21")).toBe(1);
  });
  it("includes today and excludes the day before the window", () => {
    expect(isWithinLastDays("2026-11-21", "2026-11-21", 7)).toBe(true);
    expect(isWithinLastDays("2026-11-15", "2026-11-21", 7)).toBe(true);
    expect(isWithinLastDays("2026-11-14", "2026-11-21", 7)).toBe(false);
  });
  it("excludes future dates", () => expect(isWithinLastDays("2026-11-22", "2026-11-21", 7)).toBe(false));
  it("works across month boundaries", () => expect(daysBetween("2026-10-31", "2026-11-02")).toBe(2));
});

describe("formatRelativeDay", () => {
  const ref = "2026-11-21";
  it.each([
    ["2026-11-21T09:00:00Z", "Today"],
    ["2026-11-20", "Yesterday"],
    ["2026-11-18", "3d ago"],
    ["2026-11-07", "2w ago"],
    ["2026-11-25", "Today"], // future dates clamp to today
  ])("%s → %s", (iso, expected) => expect(formatRelativeDay(iso, ref)).toBe(expected));
});

describe("date labels (UTC, locale-independent)", () => {
  it("formats short dates", () => expect(formatShortDate("2026-11-08")).toBe("Nov 8"));
  it("formats weekdays", () => expect(formatWeekday("2026-11-21")).toBe("Sat"));
});
