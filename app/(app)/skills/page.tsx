import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { getModule } from "@/config/modules";
import { SkillTracker } from "@/features/skills/components/skill-tracker";
import { SkillsSkeleton } from "@/features/skills/components/skills-skeleton";
import { getSkillGrowth } from "@/features/skills/data/growth-queries";
import { getSkills } from "@/features/skills/data/queries";
import { getCurrentUserId } from "@/lib/server/current-user";

const appModule = getModule("skills");

export const metadata: Metadata = { title: appModule.title };

/** Static shell + request-time skills section (see projects/page.tsx). */
export default function SkillsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />
      <Suspense fallback={<SkillsSkeleton />}>
        <SkillsSection />
      </Suspense>
    </div>
  );
}

async function SkillsSection() {
  const userId = await getCurrentUserId();
  const [skills, growth] = await Promise.all([getSkills(userId), getSkillGrowth(userId)]);
  return <SkillTracker skills={skills} growth={growth} />;
}
