import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { getModule } from "@/config/modules";
import { getRepositoryOptions } from "@/features/github/data/queries";
import { ProjectManager } from "@/features/projects/components/project-manager";
import { ProjectsSkeleton } from "@/features/projects/components/projects-skeleton";
import { getProjects } from "@/features/projects/data/queries";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getUserToday } from "@/lib/server/preferences";

const appModule = getModule("projects");

export const metadata: Metadata = { title: appModule.title };

/**
 * The header is static (prerendered). The project list depends on the
 * current user, so it renders at request time inside <Suspense>: the page
 * shell appears instantly and the list streams in when the query finishes.
 */
export default function ProjectsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />
      <Suspense fallback={<ProjectsSkeleton />}>
        <ProjectsSection />
      </Suspense>
    </div>
  );
}

async function ProjectsSection() {
  const userId = await getCurrentUserId();
  const [projects, { today, timeZone }, repositories] = await Promise.all([getProjects(userId), getUserToday(userId), getRepositoryOptions(userId)]);
  return <ProjectManager projects={projects} today={today} timeZone={timeZone} repositories={repositories} />;
}
