import { z } from "zod";

const id = z.string().min(1).max(64);
const numericId = z.string().regex(/^[1-9]\d{0,18}$/);
const username = z.string().trim().regex(/^[A-Za-z0-9_-]{1,40}$/);
export const stages = ["Learning", "Practicing", "Confident"] as const;
export const resolutions = ["Review", "Match", "Separate"] as const;
export const resolutionHint = {
  Review: "Stop if a manual attempt could match.",
  Match: "Link one matching manual attempt per submission. Preserve your edits and effort.",
  Separate: "Add submissions as distinct attempts on the same problem.",
};
export const profileLink = (name: string) => "https://leetcode.com/u/" + encodeURIComponent(name) + "/";
export const sourceHint = "Username is self-reported. Sync a personal record, or paste it below. No live LeetCode access or verified contest data.";
export const fileHint = "Optional GitHub source · devos/leetcode.json on the default branch of your own public repository. Only publish data you want public.";
export const submissionFile = z.strictObject({
  version: z.literal(1), username,
  submissions: z.array(z.strictObject({
    id: numericId, problemId: numericId, slug: z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().trim().min(1).max(200), difficulty: z.enum(["Easy","Medium","Hard"]),
    topics: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    submittedAt: z.iso.datetime({offset:true}).refine(v => Number.isFinite(Date.parse(v))),
    verdict: z.enum(["Accepted", "Rejected"]), language: z.string().trim().min(1).max(48).optional(),
    minutes: z.int().min(0).max(1440).optional(),
  })).min(1).max(50),
});
export type SubmissionFile = z.infer<typeof submissionFile>;
export function exampleFile(name: string) {
  return JSON.stringify({ version: 1, username: name, submissions: [
    { id: "SUBMISSION_ID", problemId: "PROBLEM_ID", slug: "two-sum", title: "Two Sum",
      difficulty: "Easy", topics: ["Array"], submittedAt: "2026-01-15T09:30:00Z", verdict: "Accepted" },
  ] }, null, 2);
}
export function parseFile(text: string) {
  if (text.length > 24000) throw new Error("Use a smaller batch (up to 24,000 characters).");
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error("Paste a complete JSON document. See the example format."); }
  const result = submissionFile.safeParse(raw);
  if (!result.success) {
    const field = result.error.issues[0].path.join(".") || "document";
    throw new Error("Check " + field + ". Use version 1, 1–50 submissions, numeric IDs in quotes and timestamps with a zone.");
  }
  return result.data;
}
export const journal = z.strictObject({ learning: z.enum(stages), notes: z.string().max(2000) });
export const practiceChange = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("connect"), username, repositoryId: id.nullable() }),
  z.strictObject({ op: z.literal("disconnect"), profileId: id }),
  z.strictObject({ op: z.literal("sync"), profileId: id, resolution: z.enum(resolutions), file: submissionFile.optional() }),
  z.strictObject({ op: z.literal("journal"), id, before: journal, data: journal }),
]);
export type PracticeChange = z.infer<typeof practiceChange>;
export const submission = z.object({
  externalId: numericId, submittedAt: z.iso.datetime(), accepted: z.boolean(), language: z.string().nullable(),
  origin: z.string(), minutesKnown: z.boolean(),
});
export const tracking = z.object({
  profile: z.object({ id, username, repositoryId: id.nullable(), lastSuccess: z.iso.datetime().nullable() }).nullable(),
  sources: z.array(z.object({ id, name: z.string() })),
  history: z.array(z.object({ id, at: z.iso.datetime(), message: z.string(), success: z.boolean() })),
});
export type Tracking = z.infer<typeof tracking>;
export const metrics = z.object({
  streak: z.number(), best: z.number(), active: z.number(), today: z.number(), weekly: z.number(),
  insight: z.string(), revisits: z.number(),
  difficulty: z.object({ Easy: z.number(), Medium: z.number(), Hard: z.number(), Unknown: z.number().optional() }),
  topics: z.array(z.object({ topic: z.string(), count: z.number() })),
  days: z.array(z.object({date:z.string(),count:z.number(),total:z.number()})),
  repositoryActivity: z.array(z.object({ id, title: z.string(), date: z.iso.date() })).optional(),
  recent: z.array(submission.extend({title:z.string()})),
});
export type Metrics = z.infer<typeof metrics>;
export const sourceName = (origin: string) => origin === "matched" ? "Linked manual" : origin === "github" ? "Personal file" : "Imported";
