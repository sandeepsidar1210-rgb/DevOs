import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { getModule } from "@/config/modules";
import { ProjectManager } from "@/features/projects/components/project-manager";
import { ProjectsSkeleton } from "@/features/projects/components/projects-skeleton";
import { getProjects } from "@/features/projects/data/queries";
import { todayKey } from "@/lib/dates";
import { getCurrentUserId } from "@/lib/server/current-user";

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
  const projects = await getProjects(userId);
  return <ProjectManager projects={projects} today={todayKey()} />;
}
