import { z } from "zod";
import { githubFeed, type FeedItem } from "@/shared/github";

const updates = `pullRequests(first: 12, orderBy: {field: UPDATED_AT, direction: DESC}) {
    nodes { title url updatedAt state repository { nameWithOwner visibility } }
  }
  issues(first: 12, orderBy: {field: UPDATED_AT, direction: DESC}) {
    nodes { title url updatedAt state repository { nameWithOwner visibility } }
  }`;
const branch = (limit: number) => `nameWithOwner visibility defaultBranchRef {
  target { ... on Commit { history(first: ${limit}) { nodes { messageHeadline url committedDate abbreviatedOid } } } }
}`;
export const RECENT = `query { viewer { databaseId ${updates}
  repositories(first: 6, ownerAffiliations: [OWNER], privacy: PUBLIC, orderBy: {field: PUSHED_AT, direction: DESC}) {
    nodes { ${branch(3)} }
  }
} }`;
export const REPO_ACTIVITY = `query ($id: ID!) { viewer { databaseId login }
  node(id: $id) { ... on Repository { id owner { login } ${branch(12)} ${updates} } }
}`;

const repo = z.object({ nameWithOwner: z.string(), visibility: z.string() });
const changes = z.object({ nodes: z.array(z.object({
  title: z.string(), url: z.string(), updatedAt: z.string(), state: z.string(), repository: repo,
})) });
const commitRepo = repo.extend({
  defaultBranchRef: z.object({
    target: z.object({ history: z.object({ nodes: z.array(z.object({
      messageHeadline: z.string(), url: z.string(), committedDate: z.string(), abbreviatedOid: z.string(),
    })) }) }),
  }).nullable(),
});
const work = z.object({ pullRequests: changes, issues: changes });
const overview = work.extend({ repositories: z.object({ nodes: z.array(commitRepo) }) });
const detail = commitRepo.extend({ ...work.shape, id: z.string(), owner: z.object({ login: z.string() }) });

export function parseActivity(raw: unknown, githubId: string, repoId?: string) {
  const result = z.object({ viewer: z.looseObject({ databaseId: z.int(), login: z.string().optional() }), node: z.unknown().optional() }).parse(raw);
  if (String(result.viewer.databaseId) !== githubId) throw new Error("Unexpected GitHub identity");
  const selected = repoId ? detail.parse(result.node) : null;
  if (selected && (selected.id !== repoId || selected.visibility !== "PUBLIC" || selected.owner.login !== result.viewer.login))
    throw new Error("Repository unavailable");
  const source = selected ?? overview.parse(result.viewer);
  const items: FeedItem[] = [];
  for (const [kind, list] of [["Pull request", source.pullRequests], ["Issue", source.issues]] as const) {
    for (const update of list.nodes) {
      if (update.repository.visibility !== "PUBLIC") continue;
      if (selected && selected.nameWithOwner !== update.repository.nameWithOwner) continue;
      items.push({ kind, title: update.title, url: update.url, at: update.updatedAt,
        repository: update.repository.nameWithOwner, state: update.state });
    }
  }
  for (const project of ("repositories" in source ? source.repositories.nodes : [source])) {
    if (project.visibility !== "PUBLIC") continue;
    for (const commit of project.defaultBranchRef?.target.history.nodes ?? []) {
      items.push({ kind: "Commit", repository: project.nameWithOwner, title: commit.messageHeadline,
        at: commit.committedDate, url: commit.url, state: commit.abbreviatedOid });
    }
  }
  return githubFeed.parse(items).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
