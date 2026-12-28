import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { PracticeChange, SubmissionFile } from "@/shared/practice";
import { dateKeyInZone, fromDateKey, toDateKey } from "@/lib/dates";
import { Refuse } from "@/lib/server/transactions";
import { difficultyMap } from "./data/mappers";
import { DSA_LIMITS, isLoggableDate, normalizeTopics } from "./lib/validation";
import { slugify } from "./lib/urls";

function reject(message: string): never {
  throw new Refuse({ ok: false, message });
}
type Resolution = Extract<PracticeChange, { op: "sync" }>["resolution"];
type Row = SubmissionFile["submissions"][number];

export function uniqueRows(file: SubmissionFile) {
  const ids = new Map<string, Row>();
  const slugs = new Map<string, string>();
  const numbers = new Map<string, string>();
  for (const row of file.submissions) {
    const previous = ids.get(row.id);
    if (previous && JSON.stringify(row) !== JSON.stringify(previous))
      reject("Two different rows have submission ID " + row.id + ". Correct the file.");
    if (
      (slugs.has(row.slug) && slugs.get(row.slug) !== row.problemId) ||
      (numbers.has(row.problemId) && numbers.get(row.problemId) !== row.slug)
    )
      reject("Problem ID and slug disagree in this batch. Check #" + row.problemId + ".");
    slugs.set(row.slug, row.problemId);
    numbers.set(row.problemId, row.slug);
    ids.set(row.id, row);
  }
  return [...ids.values()];
}

export async function reconcile(
  tx: Prisma.TransactionClient,
  userId: string,
  file: SubmissionFile,
  resolution: Resolution,
  clock: { today: string; timeZone: string },
  remote: boolean,
) {
  const platform = "LEETCODE" as const;
  const rows = uniqueRows(file);
  const previous = await tx.dsaSubmission.findMany({
    where: { userId, platform, externalId: { in: rows.map((r) => r.id) } },
  });
  const fresh = rows.filter((r) => {
    const old = previous.find((p) => p.externalId === r.id);
    if (!old) return true;
    if (
      old.externalProblemId !== r.problemId ||
      old.slug !== r.slug ||
      old.submittedAt.getTime() !== Date.parse(r.submittedAt) ||
      old.accepted !== (r.verdict === "Accepted")
    )
      reject("Submission " + r.id + " changed identity, date or verdict. Check the source. Local edits are preserved.");
    return false;
  });
  const skipped = file.submissions.length - fresh.length;
  if (!fresh.length) return "Already up to date · " + skipped + " previously seen.";
  const normalized = fresh.map((row) => {
    const instant = new Date(row.submittedAt);
    const day = dateKeyInZone(instant, clock.timeZone);
    if (!isLoggableDate(day, clock.today) || instant.getTime() > Date.now())
      reject("Submission " + row.id + " has a future or unsupported timestamp.");
    return { ...row, instant, day };
  });
  const dates = [...new Set(normalized.map((r) => r.day))].map(fromDateKey);
  const mine = await tx.dsaUserProblem.findMany({
    where: { userId, problem: { platform } },
    select: {
      id: true,
      problemId: true,
      title: true,
      url: true,
      externalProblemId: true,
      problem: { select: { slug: true } },
    },
  });
  const history = await tx.dsaAttempt.findMany({
    where: { userId, solvedAt: { in: dates } },
    select: { id: true, userProblemId: true, solvedAt: true, submissionId: true, outcome: true },
  });
  const perDay = new Map<string, number>();
  for (const a of history) {
    const key = toDateKey(a.solvedAt);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const groups = [...new Map(normalized.map((row) => [row.slug, row])).values()];
  const added: typeof groups = [];
  const targets = new Map<string, { id: string; problemId: string }>();
  const bind: Array<{ id: string; externalProblemId: string; url: string }> = [];
  for (const row of groups) {
    const byNumber = mine.find((p) => p.externalProblemId === row.problemId);
    const bySlug = mine.find((p) => p.problem.slug === row.slug);
    if (
      (byNumber && byNumber.id !== bySlug?.id) ||
      (bySlug?.externalProblemId && bySlug.externalProblemId !== row.problemId)
    )
      reject("Problem #" + row.problemId + " conflicts with a tracked URL or ID. Check the file.");
    if (!bySlug) {
      if (mine.some((p) => !p.url && slugify(p.title) === slugify(row.title)))
        reject(
          "Possible manual duplicate for #" +
            row.problemId +
            ". Set the correct problem URL on the web before syncing.",
        );
      added.push(row);
    } else {
      targets.set(row.slug, bySlug);
      if (!bySlug.externalProblemId || !bySlug.url)
        bind.push({
          id: bySlug.id,
          externalProblemId: row.problemId,
          url: bySlug.url ?? "https://leetcode.com/problems/" + row.slug + "/",
        });
    }
  }
  if (added.length) {
    if ((await tx.dsaUserProblem.count({ where: { userId } })) + added.length > DSA_LIMITS.problemsPerUser)
      reject("This batch exceeds your problem limit.");
    const details = added.map((r) => ({
      platform,
      slug: r.slug,
      title: r.title,
      difficulty: difficultyMap.toDb(r.difficulty),
      topics: normalizeTopics(r.topics ?? []),
    }));
    await tx.dsaProblem.createMany({ data: details, skipDuplicates: true });
    const catalog = await tx.dsaProblem.findMany({
      where: { platform, slug: { in: added.map((r) => r.slug) } },
      select: { id: true, slug: true },
    });
    await tx.dsaUserProblem.createMany({
      data: added.map((r, i) => {
        const target = { id: randomUUID(), problemId: catalog.find((c) => c.slug === r.slug)!.id };
        targets.set(r.slug, target);
        const { title, difficulty, topics } = details[i];
        return {
          ...target,
          userId,
          title,
          difficulty,
          topics,
          imported: true,
          externalProblemId: r.problemId,
          sourcePlatform: platform,
          url: "https://leetcode.com/problems/" + r.slug + "/",
        };
      }),
    });
  }
  const submissions: Prisma.DsaSubmissionCreateManyInput[] = [];
  const attempts: Prisma.DsaAttemptCreateManyInput[] = [];
  const matches = new Map<string, string>();
  for (const row of normalized) {
    const target = targets.get(row.slug)!;
    const accepted = row.verdict === "Accepted";
    const candidates = history.filter(
      (a) => !a.submissionId && a.userProblemId === target.id && toDateKey(a.solvedAt) === row.day,
    );
    const same = candidates.filter((a) => (a.outcome !== "NOT_SOLVED") === accepted);
    const submissionId = randomUUID();
    const link = candidates.length > 0 && resolution !== "Separate";
    if (link) {
      if (resolution === "Review")
        reject("Manual attempt on " + row.day + " for #" + row.problemId + ". Choose Match or Separate and retry.");
      if (same.length !== 1 || matches.has(same[0].id))
        reject(
          "Ambiguous manual attempt on " +
            row.day +
            " for #" +
            row.problemId +
            ". Correct the record or choose Separate.",
        );
      matches.set(same[0].id, submissionId);
    } else {
      const count = (perDay.get(row.day) ?? 0) + 1;
      if (count > DSA_LIMITS.attemptsPerDay) reject("Daily attempt limit reached on " + row.day + ".");
      perDay.set(row.day, count);
      attempts.push({
        id: randomUUID(),
        userId,
        userProblemId: target.id,
        problemId: target.problemId,
        submissionId,
        solvedAt: fromDateKey(row.day),
        outcome: accepted ? "SOLVED" : "NOT_SOLVED",
        timeMinutes: row.minutes ?? 0,
      });
    }
    submissions.push({
      id: submissionId,
      userId,
      platform,
      externalId: row.id,
      externalProblemId: row.problemId,
      slug: row.slug,
      accepted,
      submittedAt: row.instant,
      language: row.language ?? null,
      minutesKnown: link || row.minutes !== undefined,
      origin: link ? "matched" : remote ? "github" : "paste",
    });
  }
  for (const { id, externalProblemId, url } of bind)
    await tx.dsaUserProblem.update({
      where: { id, userId },
      data: { sourcePlatform: platform, externalProblemId, url },
    });
  await tx.dsaSubmission.createMany({ data: submissions });
  for (const [id, submissionId] of matches)
    await tx.dsaAttempt.update({ where: { id, userId, submissionId: null }, data: { submissionId } });
  if (attempts.length) await tx.dsaAttempt.createMany({ data: attempts });
  return attempts.length + " added · " + matches.size + " linked · " + skipped + " skipped.";
}
