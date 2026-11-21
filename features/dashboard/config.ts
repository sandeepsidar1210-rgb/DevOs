/**
 * Weekly targets shown in "Weekly progress". Fixed for now; making them
 * user-editable (stored per user) comes with goal planning in Milestone 5.
 */
export const WEEKLY_TARGETS = {
  codingMinutes: 20 * 60,
  dsaProblems: 15,
  tasksShipped: 8,
  learningSessions: 3,
} as const;

/** A day counts toward the daily-goal strip when at least this many minutes were logged. */
export const DAILY_GOAL_MINUTES = 120;
