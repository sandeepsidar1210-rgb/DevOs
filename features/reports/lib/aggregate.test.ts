import { describe, expect, it } from "vitest";
import { addMonths, buildReports, REPORT_MONTHS, REPORT_WEEKS, reportsSince, reportsToCsv, resolveMonth, weekStart, type ReportRows } from "./aggregate";

const today = "2026-12-11"; // a Friday
const none: ReportRows = { activity: [], solved: [], tasks: [], goals: [] };

describe("calendar", () => {
  it("weeks start on Monday, across months and years", () => {
    expect(weekStart("2026-12-11")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
  });
  it("months cross years, from any day", () => {
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-01");
    expect(addMonths("2026-01-15", -2)).toBe("2025-11-01");
  });
  it("resolveMonth rejects junk and the future", () => {
    expect(resolveMonth("2026-03", today)).toBe("2026-03-01");
    for (const bad of ["2027-01", "1999-12", "2026-13", "x", undefined, ["2026-03"]]) expect(resolveMonth(bad, today)).toBe("2026-12-01");
  });
});

describe("buildReports", () => {
  it("returns zero-filled periods, oldest first, ending with the current one", () => {
    const { weekly, monthly } = buildReports(none, today);
    expect(weekly).toHaveLength(REPORT_WEEKS);
    expect(monthly).toHaveLength(REPORT_MONTHS);
    expect(weekly.at(-1)).toEqual({ start: "2026-12-07", codingMinutes: 0, problemsSolved: 0, tasksCompleted: 0, goalsCompleted: 0, goalsSet: 0 });
    expect(monthly[0].start).toBe("2026-07-01");
    expect(reportsSince(today)).toBe("2026-07-01");
  });

  it("puts rows in the right week and month; counts a problem once per period; ignores the future", () => {
    const { weekly, monthly } = buildReports(
      {
        activity: [
          { date: "2026-12-07", minutes: 60 },
          { date: "2026-12-06", minutes: 30 }, // previous week, same month
          { date: "2026-12-12", minutes: 999 }, // future
          { date: "2020-01-01", minutes: 999 }, // too old
        ],
        solved: [
          { date: "2026-12-08", problemId: "a" },
          { date: "2026-12-09", problemId: "a" },
          { date: "2026-12-01", problemId: "a" },
        ],
        tasks: ["2026-12-11", "2026-11-30"],
        goals: [
          { date: "2026-12-11", completed: true },
          { date: "2026-12-10", completed: false },
          { date: "2026-12-12", completed: false }, // tomorrow
        ],
      },
      today,
    );
    expect(weekly.at(-1)).toMatchObject({ codingMinutes: 60, problemsSolved: 1, tasksCompleted: 1, goalsCompleted: 1, goalsSet: 2 });
    expect(weekly.at(-2)).toMatchObject({ start: "2026-11-30", codingMinutes: 30, problemsSolved: 1, tasksCompleted: 1 });
    expect(monthly.at(-1)).toMatchObject({ codingMinutes: 90, problemsSolved: 1, tasksCompleted: 1, goalsSet: 2 });
    expect(monthly.at(-2)).toMatchObject({ start: "2026-11-01", tasksCompleted: 1 });
  });

  it("exports a CSV, newest first", () => {
    const lines = reportsToCsv(buildReports({ ...none, activity: [{ date: today, minutes: 90 }] }, today)).trimEnd().split("\r\n");
    expect(lines).toHaveLength(1 + REPORT_WEEKS + REPORT_MONTHS);
    expect(lines[1]).toBe("Week,2026-12-07,90,0,0,0,0");
  });
});
