/**
 * DEMO SEED DATA — invented records for the demo user (prisma/seed.ts).
 * Dates are written relative to SEED_ANCHOR_DATE and shifted to "today"
 * when the seed runs, so the demo always looks current.
 */
import type { UserSkill } from "@/features/skills/types";

export const sampleSkills: UserSkill[] = [
  { id: "s1", name: "TypeScript", category: "Languages", level: 3, target: 4 },
  { id: "s2", name: "JavaScript", category: "Languages", level: 4, target: 4 },
  { id: "s3", name: "Python", category: "Languages", level: 3, target: 3 },
  { id: "s4", name: "Java", category: "Languages", level: 2, target: 3 },
  { id: "s5", name: "SQL", category: "Languages", level: 2, target: 4 },
  { id: "s6", name: "React", category: "Frontend", level: 3, target: 4 },
  { id: "s7", name: "Next.js", category: "Frontend", level: 2, target: 4 },
  { id: "s8", name: "Tailwind CSS", category: "Frontend", level: 4, target: 4 },
  { id: "s9", name: "Accessibility", category: "Frontend", level: 1, target: 3 },
  { id: "s10", name: "Node.js", category: "Backend", level: 3, target: 4 },
  { id: "s11", name: "PostgreSQL", category: "Backend", level: 2, target: 4 },
  { id: "s12", name: "REST API design", category: "Backend", level: 3, target: 4 },
  { id: "s13", name: "Prisma", category: "Backend", level: 1, target: 3 },
  { id: "s14", name: "Data structures", category: "CS Fundamentals", level: 3, target: 4 },
  { id: "s15", name: "Algorithms", category: "CS Fundamentals", level: 2, target: 4 },
  { id: "s16", name: "System design", category: "CS Fundamentals", level: 1, target: 3 },
  { id: "s17", name: "Git", category: "Tools", level: 3, target: 4 },
  { id: "s18", name: "Docker", category: "Tools", level: 1, target: 3 },
  { id: "s19", name: "Linux", category: "Tools", level: 2, target: 3 },
];
