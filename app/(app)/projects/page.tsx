import type { Metadata } from "next";
import { LocalDataBadge } from "@/components/shared/local-data-badge";
import { PageHeader } from "@/components/shared/page-header";
import { getModule } from "@/config/modules";
import { ProjectManager } from "@/features/projects/components/project-manager";

const appModule = getModule("projects");

export const metadata: Metadata = { title: appModule.title };

/**
 * Static shell + a client-side manager. Data lives in localStorage until
 * Milestone 3, so it can only be read in the browser; the server renders
 * the sample seed and React swaps in the stored data after hydration.
 */
export default function ProjectsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} actions={<LocalDataBadge />} />
      <ProjectManager />
    </div>
  );
}
