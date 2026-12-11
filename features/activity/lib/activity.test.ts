import { describe, expect, it } from "vitest";
import { fieldErrors } from "@/lib/validation/zod";
import {
  ACTIVITY_LIMITS,
  activityInputSchema,
  checkDayRoom,
  durationToMinutes,
  isLoggableActivityDate,
  remainingMinutes,
  splitMinutes,
  yAxisTicks,
} from "./activity";

const valid = { date: "2026-11-30", category: "projects", minutes: 90, note: "  Wired up the API  ", projectId: "cm123project" };

const errorsOf = (input: unknown) => {
  const result = activityInputSchema.safeParse(input);
  return result.success ? {} : fieldErrors(result.error);
};

describe("activityInputSchema", () => {
  it("accepts a full entry and trims the note", () => {
    expect(activityInputSchema.parse(valid)).toEqual({ ...valid, note: "Wired up the API" });
  });

  it("treats a missing, null, empty or blank note / project as none", () => {
    const base = { date: "2026-11-30", category: "dsa", minutes: 30 };
    expect(activityInputSchema.parse(base)).toEqual({ ...base, note: null, projectId: null });
    expect(activityInputSchema.parse({ ...base, note: null, projectId: null })).toMatchObject({ note: null, projectId: null });
    expect(activityInputSchema.parse({ ...base, note: "", projectId: "" })).toMatchObject({ note: null, projectId: null });
    expect(activityInputSchema.parse({ ...base, note: "   \n ", projectId: "  " })).toMatchObject({ note: null, projectId: null });
  });

  it("strips unknown keys: the owner and source never come from the client", () => {
    const parsed = activityInputSchema.parse({ ...valid, userId: "someone-else", source: "GITHUB", id: "x" });
    expect(parsed).not.toHaveProperty("userId");
    expect(parsed).not.toHaveProperty("source");
    expect(parsed).not.toHaveProperty("id");
  });

  it("accepts every category and refuses others (including DB spellings)", () => {
    for (const category of ["projects", "dsa", "learning"]) expect(activityInputSchema.safeParse({ ...valid, category }).success).toBe(true);
    for (const category of ["PROJECTS", "Learning", "chores", "", null]) expect(errorsOf({ ...valid, category })).toHaveProperty("category");
  });

  it("minutes: whole numbers from 1 to 1440 only", () => {
    expect(activityInputSchema.safeParse({ ...valid, minutes: 1 }).success).toBe(true);
    expect(activityInputSchema.safeParse({ ...valid, minutes: 1440 }).success).toBe(true);
    for (const minutes of [0, -5, 1441, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "60", null, undefined]) {
      expect(errorsOf({ ...valid, minutes }), String(minutes)).toHaveProperty("minutes");
    }
  });

  it("note: at most 280 characters after trimming", () => {
    expect(activityInputSchema.safeParse({ ...valid, note: "x".repeat(ACTIVITY_LIMITS.noteMax) }).success).toBe(true);
    expect(activityInputSchema.safeParse({ ...valid, note: `  ${"x".repeat(ACTIVITY_LIMITS.noteMax)}  ` }).success).toBe(true);
    expect(errorsOf({ ...valid, note: "x".repeat(ACTIVITY_LIMITS.noteMax + 1) })).toHaveProperty("note");
    expect(errorsOf({ ...valid, note: 42 })).toHaveProperty("note");
  });

  it("projectId: text up to 64 characters", () => {
    expect(errorsOf({ ...valid, projectId: "p".repeat(65) })).toHaveProperty("projectId");
    expect(errorsOf({ ...valid, projectId: 7 })).toHaveProperty("projectId");
    expect(errorsOf({ ...valid, projectId: ["a"] })).toHaveProperty("projectId");
  });

  it("date: a real calendar day in YYYY-MM-DD form", () => {
    for (const date of ["2026-02-30", "2026-13-01", "30-11-2026", "2026-11-30T00:00:00Z", "", 20261130, null]) {
      expect(errorsOf({ ...valid, date }), String(date)).toHaveProperty("date");
    }
  });

  it("reports every invalid field at once, and refuses non-objects", () => {
    expect(Object.keys(errorsOf({ date: "nope", category: "x", minutes: 0, note: "x".repeat(281) })).sort()).toEqual(["category", "date", "minutes", "note"]);
    expect(activityInputSchema.safeParse(null).success).toBe(false);
    expect(activityInputSchema.safeParse("90").success).toBe(false);
    expect(activityInputSchema.safeParse([valid]).success).toBe(false);
  });
});

describe("isLoggableActivityDate", () => {
  const today = "2026-12-06";
  it("allows today and the past back to 2000-01-01", () => {
    expect(isLoggableActivityDate(today, today)).toBe(true);
    expect(isLoggableActivityDate("2026-12-05", today)).toBe(true);
    expect(isLoggableActivityDate("2000-01-01", today)).toBe(true);
  });
  it("refuses the future, earlier than 2000 and invalid dates", () => {
    expect(isLoggableActivityDate("2026-12-07", today)).toBe(false);
    expect(isLoggableActivityDate("1999-12-31", today)).toBe(false);
    expect(isLoggableActivityDate("2026-02-30", "2026-03-31")).toBe(false);
  });
  it("follows the caller's 'today', so the user's time zone decides", () => {
    // 2026-12-06 20:00 UTC is already 2026-12-07 in Asia/Kolkata.
    expect(isLoggableActivityDate("2026-12-07", "2026-12-07")).toBe(true);
    expect(isLoggableActivityDate("2026-12-07", "2026-12-06")).toBe(false);
  });
});

describe("durationToMinutes / splitMinutes", () => {
  it("combines hours and minutes; empty fields count as 0", () => {
    expect(durationToMinutes("1", "30")).toBe(90);
    expect(durationToMinutes(" 2 ", "")).toBe(120);
    expect(durationToMinutes("", "45")).toBe(45);
    expect(durationToMinutes(24, 0)).toBe(1440);
    expect(durationToMinutes("", "")).toBe(0); // the schema then says "at least 1 minute"
  });
  it("returns NaN for negative, fractional, non-numeric or > 59 minute parts", () => {
    for (const [h, m] of [["-1", "0"], ["2", "-30"], ["1.5", "0"], ["1", "0.5"], ["one", "0"], ["1e2", "0"], ["0", "60"], [-1, 0], [1.5, 0], [0, 75]] as const) {
      expect(durationToMinutes(h, m), `${h}h ${m}m`).toBeNaN();
    }
  });
  it("a NaN duration is reported as a minutes error by the schema", () => {
    expect(errorsOf({ ...valid, minutes: durationToMinutes("2", "-30") })).toHaveProperty("minutes");
  });
  it("splits totals back into the form fields", () => {
    expect(splitMinutes(90)).toEqual({ hours: 1, minutes: 30 });
    expect(splitMinutes(45)).toEqual({ hours: 0, minutes: 45 });
    expect(splitMinutes(1440)).toEqual({ hours: 24, minutes: 0 });
    expect(splitMinutes(0)).toEqual({ hours: 0, minutes: 0 });
  });
  it("round-trips every valid entry length", () => {
    for (let total = 1; total <= ACTIVITY_LIMITS.entryMinutesMax; total++) {
      const { hours, minutes } = splitMinutes(total);
      expect(durationToMinutes(hours, minutes)).toBe(total);
    }
  });
});

describe("checkDayRoom", () => {
  const date = "2026-11-30";

  it("fits on an empty day, up to the full 24h", () => {
    expect(checkDayRoom(date, { entries: 0, minutes: 0 }, 1)).toEqual({ ok: true });
    expect(checkDayRoom(date, { entries: 0, minutes: 0 }, 1440)).toEqual({ ok: true });
  });

  it("minutes cap: exactly 1440 in total fits, one minute more doesn't", () => {
    expect(checkDayRoom(date, { entries: 3, minutes: 1380 }, 60)).toEqual({ ok: true });
    expect(checkDayRoom(date, { entries: 3, minutes: 1380 }, 61)).toEqual({
      ok: false,
      field: "minutes",
      message: "You've already logged 23h on Nov 30; at most 1h more fits.",
    });
    expect(checkDayRoom(date, { entries: 3, minutes: 1410 }, 31)).toMatchObject({ message: "You've already logged 23h 30m on Nov 30; at most 30m more fits." });
  });

  it("a full day says so plainly", () => {
    expect(checkDayRoom(date, { entries: 2, minutes: 1440 }, 1)).toEqual({
      ok: false,
      field: "minutes",
      message: "Nov 30 already has 24h logged, so no more time fits that day.",
    });
  });

  it("entries cap: the 50th entry fits, the 51st doesn't (even if minutes would)", () => {
    expect(checkDayRoom(date, { entries: 49, minutes: 49 }, 1)).toEqual({ ok: true });
    expect(checkDayRoom(date, { entries: 50, minutes: 50 }, 1)).toEqual({
      ok: false,
      field: null,
      message: "You can log up to 50 entries per day, and Nov 30 already has 50.",
    });
  });

  it("checks the entries cap before the minutes cap", () => {
    expect(checkDayRoom(date, { entries: 50, minutes: 1440 }, 30)).toMatchObject({ field: null });
  });

  it("edits: usage measured WITHOUT the edited entry, so it isn't counted twice", () => {
    // Day: 1380 min in total, of which the edited entry is 120 → 1260 without it.
    const without = { entries: 4, minutes: 1260 };
    expect(checkDayRoom(date, without, 180)).toEqual({ ok: true }); // grow 120 → 180: total 1440
    expect(checkDayRoom(date, without, 181)).toMatchObject({ ok: false, field: "minutes" }); // total 1441
    expect(checkDayRoom(date, without, 30)).toEqual({ ok: true }); // shrinking always fits
    // A full day of 50 entries: editing one of them measures 49 others, so it still fits.
    expect(checkDayRoom(date, { entries: 49, minutes: 600 }, 30)).toEqual({ ok: true });
  });

  it("moving an entry onto a full day is refused", () => {
    expect(checkDayRoom(date, { entries: 50, minutes: 500 }, 10)).toMatchObject({ ok: false });
    expect(checkDayRoom(date, { entries: 1, minutes: 1440 }, 10)).toMatchObject({ ok: false });
  });

  it("remainingMinutes never goes below zero", () => {
    expect(remainingMinutes({ entries: 0, minutes: 0 })).toBe(1440);
    expect(remainingMinutes({ entries: 5, minutes: 1000 })).toBe(440);
    expect(remainingMinutes({ entries: 5, minutes: 1500 })).toBe(0);
  });
});

describe("yAxisTicks", () => {
  it("keeps the original 0–4h axis for ordinary days", () => {
    expect(yAxisTicks(0)).toEqual([0, 60, 120, 180, 240]);
    expect(yAxisTicks(210)).toEqual([0, 60, 120, 180, 240]);
    expect(yAxisTicks(240)).toEqual([0, 60, 120, 180, 240]);
  });
  it("grows in whole-hour steps with at most 5 labels", () => {
    expect(yAxisTicks(241)).toEqual([0, 120, 240, 360]);
    expect(yAxisTicks(8 * 60)).toEqual([0, 120, 240, 360, 480]);
    expect(yAxisTicks(9 * 60)).toEqual([0, 180, 360, 540]);
    expect(yAxisTicks(1440)).toEqual([0, 360, 720, 1080, 1440]);
  });
  it("always covers the tallest bar", () => {
    for (let max = 0; max <= 1440; max += 7) {
      const ticks = yAxisTicks(max);
      expect(ticks.at(-1)!).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(5);
      expect(ticks.every((t) => t % 60 === 0)).toBe(true);
    }
  });
  it("treats negative or odd input safely", () => {
    expect(yAxisTicks(-10)).toEqual([0, 60, 120, 180, 240]);
    expect(yAxisTicks(Number.NaN)).toEqual([0, 60, 120, 180, 240]);
    expect(yAxisTicks(Number.POSITIVE_INFINITY)).toEqual([0, 60, 120, 180, 240]);
  });
});
