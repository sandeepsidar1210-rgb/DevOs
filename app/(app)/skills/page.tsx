import type { Metadata } from "next";
import { LocalDataBadge } from "@/components/shared/local-data-badge";
import { PageHeader } from "@/components/shared/page-header";
import { getModule } from "@/config/modules";
import { SkillTracker } from "@/features/skills/components/skill-tracker";

const appModule = getModule("skills");

export const metadata: Metadata = { title: appModule.title };

/** Static shell + client-side tracker (localStorage until Milestone 3). */
export default function SkillsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} actions={<LocalDataBadge />} />
      <SkillTracker />
    </div>
  );
}
