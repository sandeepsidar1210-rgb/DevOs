export const difficulties = ["Easy", "Medium", "Hard"] as const;
export const platforms = ["LeetCode", "Codeforces", "GeeksforGeeks", "HackerRank"] as const;
export const attemptOutcomes = ["Solved", "Solved with help", "Not solved"] as const;
export const problemStatuses = ["Solved", "Revisit", "Unsolved"] as const;
export const GOAL_CATEGORIES = ["DSA", "Project", "Learning", "Career"] as const;
export const ACTIVITY_CATEGORIES = ["projects", "dsa", "learning"] as const;

export function matchesProblem(
  p: { title: string; topics: string[]; platform: string; difficulty: string },
  status: string,
  filters: { query: string; status: string; platform: string; difficulty: string },
) {
  const q = filters.query.trim().toLowerCase();
  return (filters.difficulty === "All" || p.difficulty === filters.difficulty) &&
      (filters.platform === "All" || p.platform === filters.platform) &&
      (filters.status === "All" || status === filters.status) &&
      (q === "" || p.title.toLowerCase().includes(q) || p.topics.some((t) => t.toLowerCase().includes(q)));
}
