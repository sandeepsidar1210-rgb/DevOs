import { z } from "zod";
import type { Candidate } from "@/shared/repository";
import { titleFromSlug, slugify } from "../lib/urls";

const hash = z.string().regex(/^[a-f0-9]{40}$/);
const path = z.string().min(1).max(400).regex(/^[^\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+$/);
const file = z.object({ path, sha: hash });
const entry = file.extend({ type: z.string(), mode: z.string(), size: z.int().nonnegative().optional() });
export const gitTree = z.object({
  truncated: z.literal(false), tree: z.array(entry).max(4000),
}).refine(({ tree }) => new Set(tree.map(t => t.path)).size === tree.length &&
  tree.every(t => t.type === "tree" || t.type === "commit" || (t.type === "blob" && t.size !== undefined)));

const group = z.object({
  key: z.string().regex(/^[a-z0-9]{1,200}$/), files: z.array(file).min(1),
  ambiguous: z.boolean(), decision: z.enum(["pending", "skipped", "recorded"]),
});
type Group = z.infer<typeof group>;
export const manifest = z.object({ groups: z.array(group).max(2000), summary: z.string() });
export type Manifest = z.infer<typeof manifest>;
const languages = new Map(Object.entries({
  c: "C", cpp: "C++", cc: "C++", sql: "SQL", java: "Java", py: "Python", ts: "TypeScript",
  js: "JavaScript", rs: "Rust", go: "Go", kt: "Kotlin", cs: "C#", swift: "Swift",
}));
const extension = (name: string) => name.split(".").at(-1)!.toLowerCase();
const stem = (name: string) => name.split("/").at(-1)!.replace(/\.[^.]+$/, "").replace(/^\d{2,}[-_](?=[a-zA-Z])/, "");
export const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");

// Compare the pinned Git trees locally. No patch contents or 300-file compare
// limit. A missing path plus a unique identical blob is an exact rename.
export function scan(previous: Manifest, entries: z.infer<typeof gitTree>["tree"]): Manifest {
  const old = new Map(previous.groups.map(g => [g.key, g]));
  const paths = new Map(previous.groups.flatMap(g => g.files.map(f => [f.path, { g, f }] as const)));
  const files = entries.filter(f => f.type === "blob" && /^100(644|755)$/.test(f.mode) &&
    languages.has(extension(f.path)) && !f.path.split("/").some(p => p.startsWith(".")));
  const nonempty = files.filter(f => f.size! > 0);
  const current = new Set(nonempty.map(f => f.path));
  const removed = [...paths.values()].filter(({ f }) => !current.has(f.path));
  const moves = new Map<string, Group | null>();
  for (const { g, f } of removed) moves.set(f.sha, moves.has(f.sha) ? null : g);
  const copies = new Map<string, number>();
  for (const f of nonempty) copies.set(f.sha, (copies.get(f.sha) ?? 0) + 1);

  let added = 0, modified = 0, renamed = 0;
  const next = new Map<string, Group>();
  for (const { path, sha } of nonempty) {
    const key = normalize(stem(path));
    if (!key || key.length > 200) throw new Error("Unsupported solution filename");
    const prior = paths.get(path);
    const moved = !prior && copies.get(sha) === 1 ? moves.get(sha) : null;
    if (moved) renamed++;
    else if (!prior) added++;
    else if (prior.f.sha !== sha) modified++;
    const saved = old.get(key);
    const item: Group = next.get(key) ?? {
      key, files: [], decision: saved?.decision ?? moved?.decision ?? "pending",
      ambiguous: false,
    };
    if (moved && moved.key !== key && saved && saved.decision !== moved.decision) item.decision = "pending";
    item.ambiguous ||= copies.get(sha)! > 1 || item.files.some(f =>
      extension(f.path) === extension(path) || slugify(stem(f.path)) !== slugify(stem(path)));
    item.files.push({ path, sha });
    next.set(key, item);
  }
  const groups = [...next.values()].sort((a, b) => a.key.localeCompare(b.key));
  return manifest.parse({
    groups,
    summary: [
      added + " new", modified + " modified", renamed + " renamed", (removed.length - renamed) + " removed",
      (nonempty.length - groups.length) + " grouped", (files.length - nonempty.length) + " empty",
    ].join(" · "),
  });
}

// Long names such as validparantheses and validparanthesis can differ by
// one letter. Warn on both without merging them or treating 3Sum as 4Sum.
function spellingConflicts(groups: Group[]) {
  const names = groups.map(g => g.key).filter(k => k.length >= 8 && k.length <= 64);
  const conflicts = new Set<string>();
  for (let i = 0; i < 64; i++) {
    const seen = new Map<string, string>();
    for (const key of names) {
      if (i >= key.length || !/[a-z]/.test(key[i])) continue;
      const pattern = key.slice(0, i) + "_" + key.slice(i + 1);
      const similar = seen.get(pattern);
      if (similar) {
        conflicts.add(similar);
        conflicts.add(key);
      } else seen.set(pattern, key);
    }
  }
  return conflicts;
}

export type Owned = { slug: string; title: string; difficulty: NonNullable<Candidate["difficulty"]>; solved: boolean };
export function suggestions(data: Manifest, catalog: string[], owned: Owned[]): Candidate[] {
  const conflicts = spellingConflicts(data.groups);
  const index = new Map<string, Set<string>>();
  for (const slug of catalog) {
    const key = normalize(slug);
    if (!index.has(key)) index.set(key, new Set());
    index.get(key)!.add(slug);
  }
  return data.groups.filter(g => g.decision === "pending").map(g => {
    const mine = owned.filter(p => normalize(p.slug) === g.key || normalize(p.title) === g.key);
    const slugs = index.get(g.key);
    const ambiguous = g.ambiguous || conflicts.has(g.key) || mine.length > 1 || (slugs?.size ?? 0) > 1;
    const match = ambiguous ? undefined : mine[0];
    const slug = !ambiguous && slugs?.size === 1 ? [...slugs][0] : undefined;
    const hint = stem(g.files[0].path).replace(/([a-z])([A-Z])/g, "$1 $2");
    return {
      key: g.key, paths: g.files.map(f => f.path),
      languages: [...new Set(g.files.map(f => languages.get(extension(f.path))!))],
      title: match?.title ?? (slug ? titleFromSlug(slug) : hint.replace(/[-_]+/g, " ").trim()),
      match: ambiguous ? "Ambiguous" : match ? "Tracked" : slug ? "Catalog" : "Filename",
      difficulty: match?.difficulty ?? null, solved: !!match?.solved,
    };
  });
}
