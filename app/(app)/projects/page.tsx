import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { getModule } from "@/config/modules";
import { ProjectBoard } from "@/features/projects/components/project-board";
import { getProjects } from "@/features/projects/data/get-projects";
import { IS_SAMPLE_DATA, SAMPLE_TODAY } from "@/lib/sample-data";

const appModule = getModule("projects");

export const metadata: Metadata = { title: appModule.title };

export default async function ProjectsPage() {
  const projects = await getProjects();

  return (
    <div className="space-y-6">
      <PageHeader
        title={appModule.title}
        description={appModule.description}
        actions={IS_SAMPLE_DATA ? <SampleDataBadge /> : null}
      />
      <ProjectBoard projects={projects} referenceDate={SAMPLE_TODAY} />
    </div>
  );
}
