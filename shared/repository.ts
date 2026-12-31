import { z } from "zod";

const version = z.uuid();
const key = z.string().regex(/^[a-z0-9]{1,200}$/);
export const levels = ["Easy", "Medium", "Hard"] as const;
export const repositoryChange = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("scan"), version: version.nullable() }),
  z.strictObject({ op: z.literal("disconnect"), version }),
  z.strictObject({ op: z.literal("skip"), version, key }),
  z.strictObject({
    op: z.literal("complete"), version, key, date: z.iso.date(),
    title: z.string().trim().min(1).max(200), difficulty: z.enum(levels),
    timeMinutes: z.int().min(0).max(1440),
  }),
]);

const candidate = z.object({
  key, paths: z.array(z.string()), languages: z.array(z.string()),
  title: z.string(), difficulty: z.enum(levels).nullable(),
  match: z.enum(["Tracked", "Catalog", "Filename", "Ambiguous"]),
  solved: z.boolean(),
});
export const repositoryView = z.discriminatedUnion("available", [
  z.object({ available: z.literal(false) }),
  z.object({
    automation: z.enum(["off","setup","ready","processing","failed"]).optional(),
    available: z.literal(true), name: z.string(), version: version.nullable(),
    lastSync: z.iso.datetime().nullable(), head: z.string().nullable(),
    pending: z.array(candidate), reviewed: z.int(), summary: z.string(),
  }),
]);
export type RepositoryChange = z.infer<typeof repositoryChange>;
export type Queue = Extract<z.infer<typeof repositoryView>, { available: true }>;
export type Candidate = z.infer<typeof candidate>;

export function syncFeedback(status: Queue["automation"]) {
  switch (status) {
    case "setup": return "Scan once to establish a baseline for automatic sync.";
    case "processing": return "Processing GitHub changes...";
    case "failed": return "Sync interrupted. Check the GitHub App installation and limits, then sync changes again.";
    case "ready": return "New solutions count on the local detection date. Ambiguous matches stay here for review.";
    default: return "Manual sync. Push automation needs server setup.";
  }
}

export function reviewDraft(item: Candidate) {
  return { title: item.title, difficulty: item.difficulty, date: "", minutes: "" };
}

export function completion(version: string, item: Candidate, draft: ReturnType<typeof reviewDraft>) {
  return repositoryChange.safeParse({
    op: "complete", version, key: item.key, title: draft.title, difficulty: draft.difficulty,
    date: draft.date.trim(), timeMinutes: /^\d{1,4}$/.test(draft.minutes.trim()) ? Number(draft.minutes) : null,
  });
}
