import { repositoryChange, repositoryView } from "./repository";
import { z } from "zod";
import { journal, metrics, submission, tracking } from "./practice";
import { ACTIVITY_CATEGORIES, GOAL_CATEGORIES, difficulties, platforms, attemptOutcomes, problemStatuses } from "./options";

const day = z.iso.date();
const id = z.string().min(1).max(64);
const requestId = z.string().regex(/^[a-zA-Z0-9_-]{16,64}$/);
const goalFields = z.strictObject({ title: z.string(), category: z.enum(GOAL_CATEGORIES) });
const goal = goalFields.extend({ id, completed: z.boolean() });
const project = z.object({ id, name: z.string() });
const time = z.strictObject({
  date: day, category: z.enum(ACTIVITY_CATEGORIES), minutes: z.int(),
  note: z.string().nullable(), projectId: id.nullable(),
});
const entry = time.omit({ projectId: true }).extend({ id, editable: z.boolean(), project: project.nullable() });
const attempt = z.strictObject({ date: day, timeMinutes: z.int(), outcome: z.enum(attemptOutcomes) });
const problemFields = z.strictObject({
  title: z.string(), platform: z.enum(platforms), difficulty: z.enum(difficulties),
  topics: z.array(z.string()), url: z.string().nullable(),
});
const problem = problemFields.extend({
  difficulty: z.enum([...difficulties, "Unknown"]),
  id, slug: z.string(), revisit: z.boolean(), status: z.enum(problemStatuses),
  attempts: z.array(attempt.extend({ id })),
});

// These are the wire shapes. Domain limits, normalization, ownership and
// date windows are enforced by the same services as the web forms.
export const writes = {
  repository: repositoryChange,
  goals: z.discriminatedUnion("op", [
    z.strictObject({ op: z.literal("create"), requestId, data: goalFields.extend({ date: day }) }),
    z.strictObject({ op: z.literal("edit"), id, before: goalFields, data: goalFields }),
    z.strictObject({ op: z.literal("complete"), id, completed: z.boolean() }),
  ]),
  activity: z.discriminatedUnion("op", [
    z.strictObject({ op: z.literal("create"), requestId, data: time }),
    z.strictObject({ op: z.literal("edit"), id, before: time, data: time }),
  ]),
  dsa: z.discriminatedUnion("op", [
    z.strictObject({ op: z.literal("log"), requestId, data: problemFields.extend({ ...attempt.shape, url: z.string() }) }),
    z.strictObject({ op: z.literal("attempt"), id, requestId, data: attempt }),
    z.strictObject({ op: z.literal("edit"), id, before: attempt, data: attempt }),
    z.strictObject({ op: z.literal("revisit"), id, revisit: z.boolean() }),
  ]),
};

const minuteDay = z.object({ date: day, minutes: z.number() });
const calendar = { today: day, timeZone: z.string() };
export const reads = {
  repository: repositoryView,
  practice: z.object({
    ...calendar, solved: z.number(), tracking, metrics,
    problems: z.array(problem.extend({ ...journal.shape, imported: z.boolean(), externalProblemId: z.string().nullable(),
      attempts: z.array(attempt.extend({ id, repository: z.boolean().optional(), submission: submission.nullable() })),
    })),
  }),
  today: z.object({
    ...calendar, goals: z.array(goal), week: z.array(minuteDay), recent: z.array(entry),
    solved: z.number(), solvedThisWeek: z.number(), targetCodingMinutes: z.number(), targetDsaProblems: z.number(),
  }),
  goals: z.object({ ...calendar, date: day, goals: z.array(goal), total: z.number(), completed: z.number() }),
  activity: z.object({
    ...calendar, date: day, days: z.array(minuteDay), entries: z.array(entry), projects: z.array(project),
  }),
  dsa: z.object({ ...calendar, problems: z.array(problem), solved: z.number() }),
};

export type Daily = { [K in keyof typeof reads]: z.infer<(typeof reads)[K]> };
export type Changes = { [K in keyof typeof writes]: z.infer<(typeof writes)[K]> };
export type Goal = z.infer<typeof goal>;
export type TimeEntry = z.infer<typeof entry>;
export type Problem = Daily["practice"]["problems"][number];
export type Attempt = Problem["attempts"][number];
