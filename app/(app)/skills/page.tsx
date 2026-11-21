import type { Metadata } from "next";
import { ArrowRight, Gauge, Layers, Target } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { getModule } from "@/config/modules";
import { LevelMeter } from "@/features/skills/components/level-meter";
import { getSkills } from "@/features/skills/data/get-skills";
import { focusSkills, groupByCategory, skillGap } from "@/features/skills/lib/skills";
import { levelLabels } from "@/features/skills/types";
import { IS_SAMPLE_DATA } from "@/lib/sample-data";

const appModule = getModule("skills");

export const metadata: Metadata = { title: appModule.title };

export default async function SkillsPage() {
  const skills = await getSkills();
  const atTarget = skills.filter((s) => skillGap(s) === 0).length;
  const avgLevel = skills.reduce((sum, s) => sum + s.level, 0) / Math.max(skills.length, 1);
  const focus = focusSkills(skills);

  return (
    <div className="space-y-6">
      <PageHeader
        title={appModule.title}
        description={appModule.description}
        actions={IS_SAMPLE_DATA ? <SampleDataBadge /> : null}
      />

      <section aria-label="Skills summary" className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <StatCard label="Skills tracked" value={String(skills.length)} icon={Layers} />
        <StatCard label="At target" value={`${atTarget}/${skills.length}`} change="Level meets target" icon={Target} />
        <StatCard label="Average level" value={avgLevel.toFixed(1)} change="Out of 5" icon={Gauge} />
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-3">
        <div className="grid gap-4 md:grid-cols-2 xl:col-span-2">
          {groupByCategory(skills).map((group) => (
            <SectionCard key={group.category} title={group.category} description={`${group.skills.length} skills`}>
              <ul className="space-y-3">
                {group.skills.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm">{s.name}</span>
                    <div className="flex shrink-0 items-center gap-3">
                      <LevelMeter level={s.level} target={s.target} />
                      <span className="w-9 text-right font-mono text-xs text-subtle-foreground tabular-nums">
                        {s.level}/{s.target}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </SectionCard>
          ))}
        </div>

        <SectionCard title="Focus next" description="Biggest gaps between current and target level" className="xl:sticky xl:top-20">
          <ol className="space-y-3">
            {focus.map((s, i) => (
              <li key={s.id} className="flex items-start gap-3">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded bg-muted font-mono text-[11px] text-muted-foreground">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{s.name}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    {levelLabels[s.level]} <ArrowRight className="size-3" aria-label="to" /> {levelLabels[s.target]}
                  </p>
                </div>
                <span className="ml-auto font-mono text-xs text-primary">+{skillGap(s)}</span>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 border-t pt-4 text-[11px] text-subtle-foreground">
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-primary" /> Current</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full border border-primary/50" /> To target</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-success" /> At target</span>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
