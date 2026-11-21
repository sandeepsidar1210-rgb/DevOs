/**
 * DEMO SEED DATA — invented records for the demo user (prisma/seed.ts).
 * Dates are written relative to SEED_ANCHOR_DATE and shifted to "today"
 * when the seed runs, so the demo always looks current.
 */
import type { Project } from "@/features/projects/types";

const t = (id: string, title: string, done: boolean) => ({ id, title, done });

export const sampleProjects: Project[] = [
  {
    id: "p1",
    name: "DevOS",
    description: "Personal developer command center",
    status: "In progress",
    stack: ["Next.js", "TypeScript", "Prisma"],
    updatedAt: "2026-11-21T04:30:00Z",
    tasks: [
      t("p1t1", "Dashboard layout", true),
      t("p1t2", "Module page shells", true),
      t("p1t3", "Prisma schema and migrations", false),
      t("p1t4", "Better Auth with GitHub OAuth", false),
      t("p1t5", "DSA log CRUD", false),
      t("p1t6", "GitHub sync job", false),
      t("p1t7", "AI mentor chat", false),
      t("p1t8", "Deploy to production", false),
    ],
  },
  {
    id: "p2",
    name: "Campus Events API",
    description: "REST API for college event registrations",
    status: "Shipping",
    stack: ["Node.js", "Express", "PostgreSQL"],
    updatedAt: "2026-11-20T17:10:00Z",
    tasks: [
      t("p2t1", "Event and registration models", true),
      t("p2t2", "JWT auth", true),
      t("p2t3", "Rate limiting", true),
      t("p2t4", "Email confirmations", true),
      t("p2t5", "OpenAPI docs", true),
      t("p2t6", "Load test registration endpoint", false),
    ],
  },
  {
    id: "p3",
    name: "Algo Visualizer",
    description: "Step-through visualisations of sorting algorithms",
    status: "In progress",
    stack: ["React", "Canvas"],
    updatedAt: "2026-11-18T12:00:00Z",
    tasks: [
      t("p3t1", "Bubble and insertion sort", true),
      t("p3t2", "Merge sort with recursion view", true),
      t("p3t3", "Playback controls", true),
      t("p3t4", "Quick sort partition view", false),
      t("p3t5", "Shareable links", false),
    ],
  },
  {
    id: "p4",
    name: "Portfolio v2",
    description: "Rebuild personal site with case studies",
    status: "Planning",
    stack: ["Astro", "MDX"],
    updatedAt: "2026-11-14T10:00:00Z",
    tasks: [
      t("p4t1", "Pick three case studies", true),
      t("p4t2", "Wireframes", false),
      t("p4t3", "Write case study drafts", false),
    ],
  },
  {
    id: "p5",
    name: "Expense Splitter",
    description: "Split shared expenses with friends",
    status: "Paused",
    stack: ["React Native", "Firebase"],
    updatedAt: "2026-11-09T08:45:00Z",
    tasks: [
      t("p5t1", "Group and member screens", true),
      t("p5t2", "Add expense flow", true),
      t("p5t3", "Balance calculation", false),
      t("p5t4", "Settle-up reminders", false),
      t("p5t5", "Offline sync", false),
    ],
  },
];
