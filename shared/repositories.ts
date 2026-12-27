import type { Repository } from "./github";

export const repoFilters = ["All", "Original", "Forks", "Archived"] as const;
export function filterRepositories(repos: Repository[], term: string, filter: string, language: string) {
  const needle = term.toLowerCase().trim();
  return repos.filter(r =>
    (filter === "All" || (filter === "Original" && !r.isFork && !r.isArchived) ||
      (filter === "Forks" && r.isFork) || (filter === "Archived" && r.isArchived)) &&
    (!language || language === r.primaryLanguage) &&
    [r.fullName, r.description, r.primaryLanguage].some(text => text?.toLowerCase().includes(needle)));
}

export const repositoryLanguages = (repos: Repository[]) =>
  Array.from(new Set(repos.flatMap(r => r.primaryLanguage ? [r.primaryLanguage] : []))).sort();
