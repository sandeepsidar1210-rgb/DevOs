import "server-only";
import type { Prisma, Difficulty } from "@/lib/generated/prisma/client";
import { fromDateKey } from "@/lib/dates";
import { Refuse } from "@/lib/server/transactions";
import { DSA_LIMITS } from "../lib/validation";
import { slugify, SLUG_MAX } from "../lib/urls";
import { normalize, suggestions, type Manifest } from "./scan";

const topicNames = ["Array", "String", "Hash Table", "Binary Search", "Tree", "Graph", "Stack", "Queue",
  "Dynamic Programming", "Linked List", "Two Pointers", "Sliding Window", "Math", "Sorting", "Greedy",
  "Backtracking", "Binary Tree", "Heap", "Recursion", "Bit Manipulation", "Trie", "Matrix", "BFS", "DFS"];

export function metadata(paths: string[]) {
  const dirs = new Set(paths.flatMap(p => p.split("/").slice(0,-1).map(normalize)));
  const levels = (["EASY","MEDIUM","HARD"] as const).filter(d => dirs.has(d.toLowerCase()));
  const difficulty: Difficulty = levels.length === 1 ? levels[0] : "UNKNOWN";
  const topics = topicNames.filter(t => dirs.has(normalize(t))).slice(0, DSA_LIMITS.topicsMax);
  return { difficulty, topics };
}

// Reconcile one complete tree inside the checkpoint transaction. Existing
// personal metadata wins, even when the catalog has a different title.
export async function recordChanges(tx: Prisma.TransactionClient, userId: string, date: string,
  previous: Manifest, next: Manifest) {
  const oldBlobs = new Set(previous.groups.flatMap(g => g.files.map(f => f.sha)));
  const changed = next.groups.filter(g => g.decision !== "skipped" &&
    g.files.some(f => !oldBlobs.has(f.sha)));
  const platform = "LEETCODE" as const;
  const solvedAt = fromDateKey(date);
  const owned = await tx.dsaUserProblem.findMany({
    where: { userId, problem: { platform } },
    select: { id: true, problemId: true, title: true, difficulty: true, topics: true, problem: { select: { slug: true } },
      attempts: { select: { repositoryKey: true, outcome: true } } },
  });
  const catalog = await tx.dsaProblem.findMany({ where: { platform }, select: { slug: true } });
  const candidates = suggestions(next, catalog.map(c => c.slug), []);
  const index = new Map<string, typeof owned>();
  for (const p of owned) {
    const keys = new Set([normalize(p.title), normalize(p.problem.slug), ...p.attempts.map(a => a.repositoryKey)]);
    for (const key of keys) if (key) index.set(key, [...(index.get(key) ?? []), p]);
  }
  const additions: Prisma.DsaProblemCreateManyInput[] = [];
  const newRows: Prisma.DsaUserProblemCreateManyInput[] = [];
  const attempts: Prisma.DsaAttemptCreateManyInput[] = [];
  const accepted = new Set<string>();
  const targets = new Set<string>();
  let updates = 0;
  let revisions = 0;
  for (const group of changed) {
    const candidate = candidates.find(c => c.key === group.key);
    const meta = metadata(group.files.map(f => f.path));
    const matches = index.get(group.key) ?? [];
    if (matches.length > 1 || candidate?.match === "Ambiguous" || group.ambiguous) continue;
    const mine = matches[0];
    if (mine && targets.has(mine.id)) continue;
    if (mine) targets.add(mine.id);
    // Revisions enrich missing fields only on auto-created records. Never
    // reinstate a deleted or manually corrected attempt on a later edit.
    if (mine?.attempts.some(a => a.repositoryKey === group.key)) {
      const difficulty = mine.difficulty === "UNKNOWN" && meta.difficulty !== "UNKNOWN" ? meta.difficulty : undefined;
      const topics = !mine.topics.length && meta.topics.length ? meta.topics : undefined;
      if (difficulty || topics) {
        const enriched = await tx.dsaUserProblem.updateMany({
          where: { id: mine.id, userId, imported: true, externalProblemId: null },
          data: { difficulty, topics },
        });
        updates += enriched.count;
      }
    }
    if (!candidate) { if (mine) revisions++; continue; }
    const slug = slugify(candidate.title);
    if (!slug || slug.length > SLUG_MAX || candidate.title.length > DSA_LIMITS.titleMax) continue;
    accepted.add(group.key);
    if (mine?.attempts.some(a => a.repositoryKey || a.outcome !== "NOT_SOLVED")) continue;
    const userProblemId = mine?.id ?? crypto.randomUUID();
    if (!mine) {
      additions.push({ platform, slug, title: candidate.title, ...meta });
      newRows.push({ userId, id: userProblemId, problemId: slug, title: candidate.title, ...meta, imported: true });
    }
    attempts.push({ userId, userProblemId, problemId: mine?.problemId ?? slug, repositoryKey: group.key,
      solvedAt, timeMinutes: 0, outcome: "SOLVED" });
  }
  if (attempts.length && (await tx.dsaAttempt.count({ where: { userId, solvedAt } })) + attempts.length > DSA_LIMITS.attemptsPerDay)
    throw new Refuse({ ok: false, message: "Daily attempt limit reached. Sync again tomorrow." });
  if (additions.length) {
    if ((await tx.dsaUserProblem.count({ where: { userId } })) + additions.length > DSA_LIMITS.problemsPerUser)
      throw new Refuse({ ok: false, message: "Problem limit reached. Check your DSA log." });
    await tx.dsaProblem.createMany({ data: additions, skipDuplicates: true });
    const ids = new Map((await tx.dsaProblem.findMany({ where: { platform, slug: { in: additions.map(p => p.slug) } },
      select: { slug: true, id: true } })).map(p => [p.slug,p.id]));
    for (const row of newRows) {
      row.problemId = ids.get(row.problemId)!;
      attempts.find(a => a.userProblemId === row.id)!.problemId = row.problemId;
    }
    await tx.dsaUserProblem.createMany({ data: newRows });
  }
  if (attempts.length) await tx.dsaAttempt.createMany({ data: attempts });
  return {
    groups: next.groups.map(g => accepted.has(g.key) ? { ...g, decision: "recorded" as const } : g),
    summary: changed.length + " detected · " + attempts.length + " solves · " + updates + " metadata updates / " + revisions + " revisions · " + next.summary,
  };
}
