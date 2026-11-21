import {
  BarChart3,
  Bot,
  Briefcase,
  Code2,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

/**
 * Single source of truth for DevOS modules.
 * The sidebar, the top bar title and the placeholder pages all read from
 * here, so adding a module means editing one array.
 */
export type ModuleGroup = "Overview" | "Track" | "Grow";

export interface AppModule {
  id: string;
  title: string;
  href: string;
  icon: LucideIcon;
  group: ModuleGroup;
  description: string;
  /** Roadmap milestone in which the module becomes functional. */
  milestone: number;
  plannedFeatures: string[];
}

export const appModules: AppModule[] = [
  {
    id: "dashboard",
    title: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    group: "Overview",
    description: "Your developer command center at a glance.",
    milestone: 1,
    plannedFeatures: [],
  },
  {
    id: "github",
    title: "GitHub Analytics",
    href: "/github",
    icon: GitBranch,
    group: "Track",
    description: "Contributions, repositories, languages and streaks from GitHub.",
    milestone: 7,
    plannedFeatures: [
      "Connect your GitHub account with OAuth",
      "Contribution heatmap and streaks",
      "Language and repository breakdown",
      "Pull request and commit trends",
    ],
  },
  {
    id: "dsa",
    title: "DSA Tracker",
    href: "/dsa",
    icon: Code2,
    group: "Track",
    description: "Log solved problems and see your topic coverage.",
    milestone: 5,
    plannedFeatures: [
      "Log problems by platform, difficulty and topic",
      "Topic coverage and difficulty split",
      "Spaced-repetition revision queue",
    ],
  },
  {
    id: "projects",
    title: "Projects",
    href: "/projects",
    icon: FolderKanban,
    group: "Track",
    description: "Manage personal projects, tasks and tech stacks.",
    milestone: 5,
    plannedFeatures: [
      "Projects with status, stack and links",
      "Task lists per project",
      "Link projects to GitHub repositories",
    ],
  },
  {
    id: "skills",
    title: "Skills",
    href: "/skills",
    icon: Sparkles,
    group: "Track",
    description: "Track skill levels and the evidence behind them.",
    milestone: 6,
    plannedFeatures: [
      "Self-assessed levels with target levels",
      "Evidence from projects and problems",
      "Learning goals and resources",
    ],
  },
  {
    id: "mentor",
    title: "AI Mentor",
    href: "/mentor",
    icon: Bot,
    group: "Grow",
    description: "Personalised guidance based on your own activity.",
    milestone: 9,
    plannedFeatures: [
      "Chat grounded in your DevOS data",
      "Weekly insights and recommendations",
      "Interview practice prompts",
    ],
  },
  {
    id: "internships",
    title: "Internship Prep",
    href: "/internships",
    icon: Briefcase,
    group: "Grow",
    description: "Applications pipeline and interview preparation.",
    milestone: 6,
    plannedFeatures: [
      "Application pipeline from applied to offer",
      "Interview rounds and notes",
      "Preparation checklist",
    ],
  },
  {
    id: "reports",
    title: "Reports",
    href: "/reports",
    icon: BarChart3,
    group: "Grow",
    description: "Weekly and monthly productivity reports.",
    milestone: 8,
    plannedFeatures: [
      "Weekly and monthly summaries",
      "Trends across coding, DSA and goals",
      "Export reports",
    ],
  },
];

export const moduleGroups: ModuleGroup[] = ["Overview", "Track", "Grow"];

export function getModule(id: string): AppModule {
  const appModule = appModules.find((m) => m.id === id);
  if (!appModule) throw new Error(`Unknown module: ${id}`);
  return appModule;
}

/** Find the module whose route matches the current pathname. */
export function getModuleByPathname(pathname: string): AppModule | undefined {
  if (pathname === "/") return getModule("dashboard");
  return appModules.find(
    (m) => m.href !== "/" && (pathname === m.href || pathname.startsWith(`${m.href}/`)),
  );
}
