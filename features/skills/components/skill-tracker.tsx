"use client";

import { useState } from "react";
import { ArrowRight, Gauge, Layers, MoreHorizontal, Pencil, Plus, RotateCcw, Sparkles, Target, Trash2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { averageLevel, focusSkills, groupByCategory, skillGap, targetProgress } from "../lib/skills";
import { skillActions, useSkills } from "../store/skills-store";
import { levelLabels, type UserSkill } from "../types";
import { LevelPicker } from "./level-picker";
import { SkillFormDialog } from "./skill-form-dialog";

type DialogState = { type: "none" } | { type: "create" } | { type: "edit"; skill: UserSkill } | { type: "delete"; skill: UserSkill } | { type: "reset" };

/**
 * Everything on this page is derived from one list of skills, so any
 * change (add, edit, delete, level click) updates every stat, meter and
 * the focus list in the same render.
 */
export function SkillTracker() {
  const { skills, ready } = useSkills();
  const [dialog, setDialog] = useState<DialogState>({ type: "none" });
  const close = () => setDialog({ type: "none" });

  const atTarget = skills.filter((s) => skillGap(s) === 0).length;
  const progress = targetProgress(skills);
  const focus = focusSkills(skills);
  const otherNames = (exceptId?: string) => skills.filter((s) => s.id !== exceptId).map((s) => s.name);

  if (!ready) return <SkillTrackerSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={() => setDialog({ type: "create" })}>
          <Plus /> Add skill
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon-sm" aria-label="More skill actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDialog({ type: "reset" })}>
              <RotateCcw /> Reset to sample data
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <section aria-label="Skills summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Skills tracked" value={String(skills.length)} icon={Layers} />
        <StatCard label="At target" value={`${atTarget}/${skills.length}`} change="Level meets target" icon={Target} />
        <StatCard label="Progress to targets" value={`${progress}%`} change="Levels earned / targeted" icon={TrendingUp} />
        <StatCard label="Average level" value={averageLevel(skills).toFixed(1)} change="Out of 5" icon={Gauge} />
      </section>

      {skills.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <EmptyState
            icon={Sparkles}
            title="No skills yet"
            description="Add the skills you're building, with a current and target level."
            action={
              <Button size="sm" onClick={() => setDialog({ type: "create" })}>
                <Plus /> Add skill
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <div className="grid gap-4 md:grid-cols-2 xl:col-span-2">
            {groupByCategory(skills).map((group) => {
              const groupProgress = targetProgress(group.skills);
              return (
                <SectionCard
                  key={group.category}
                  title={group.category}
                  description={`${group.skills.length} skill${group.skills.length === 1 ? "" : "s"} · ${groupProgress}% to target`}
                >
                  <ProgressBar value={groupProgress} label={`${group.category} progress to targets`} tone={groupProgress === 100 ? "success" : "primary"} className="mb-3" />
                  <ul className="space-y-1">
                    {group.skills.map((s) => (
                      <li key={s.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
                        <LevelPicker skillName={s.name} level={s.level} target={s.target} onChange={(level) => skillActions.setLevel(s.id, level)} />
                        <span className="w-8 text-right font-mono text-xs text-subtle-foreground tabular-nums">
                          {s.level}/{s.target}
                        </span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${s.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setDialog({ type: "edit", skill: s })}>
                              <Pencil /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ type: "delete", skill: s })}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              );
            })}
          </div>

          <SectionCard title="Focus next" description="Biggest gaps between current and target level" className="xl:sticky xl:top-20">
            {focus.length === 0 ? (
              <p className="text-sm text-success">Every skill is at its target. Time to raise the bar.</p>
            ) : (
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
            )}
            <div className="mt-5 space-y-2 border-t pt-4 text-[11px] text-subtle-foreground">
              <p>Click a segment to set a skill&apos;s current level.</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-primary" /> Current</span>
                <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full border border-primary/50" /> To target</span>
                <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-success" /> At target</span>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      <SkillFormDialog
        open={dialog.type === "create" || dialog.type === "edit"}
        onOpenChange={(open) => !open && close()}
        skill={dialog.type === "edit" ? dialog.skill : undefined}
        otherNames={otherNames(dialog.type === "edit" ? dialog.skill.id : undefined)}
        onSave={(input) => (dialog.type === "edit" ? skillActions.update(dialog.skill.id, input) : skillActions.create(input))}
      />
      <ConfirmDialog
        open={dialog.type === "delete"}
        onOpenChange={(open) => !open && close()}
        title="Delete skill?"
        description={
          dialog.type === "delete" && (
            <>
              <span className="font-medium text-foreground">{dialog.skill.name}</span> will be removed from this browser. This can&apos;t be undone.
            </>
          )
        }
        confirmLabel="Delete skill"
        destructive
        onConfirm={() => dialog.type === "delete" && skillActions.remove(dialog.skill.id)}
      />
      <ConfirmDialog
        open={dialog.type === "reset"}
        onOpenChange={(open) => !open && close()}
        title="Reset to sample data?"
        description="All your skill changes in this browser will be replaced with the original sample skills."
        confirmLabel="Reset skills"
        destructive
        onConfirm={skillActions.resetToSample}
      />
    </div>
  );
}

function SkillTrackerSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading skills">
      <div className="flex justify-end">
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-56 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
