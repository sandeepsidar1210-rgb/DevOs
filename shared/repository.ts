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
    available: z.literal(true), name: z.string(), version: version.nullable(),
    lastSync: z.iso.datetime().nullable(), head: z.string().nullable(),
    pending: z.array(candidate), reviewed: z.int(), summary: z.string(),
  }),
]);
export type RepositoryChange = z.infer<typeof repositoryChange>;
export type Queue = Extract<z.infer<typeof repositoryView>, { available: true }>;
export type Candidate = z.infer<typeof candidate>;

export function reviewDraft(item: Candidate) {
  return { title: item.title, difficulty: item.difficulty, date: "", minutes: "" };
}

export function completion(version: string, item: Candidate, draft: ReturnType<typeof reviewDraft>) {
  return repositoryChange.safeParse({
    op: "complete", version, key: item.key, title: draft.title, difficulty: draft.difficulty,
    date: draft.date.trim(), timeMinutes: /^\d{1,4}$/.test(draft.minutes.trim()) ? Number(draft.minutes) : null,
  });
}
