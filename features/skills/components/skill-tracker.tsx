"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ArrowRight, FileCheck, Gauge, Layers, MoreHorizontal, Pencil, Plus, Sparkles, Target, Trash2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DialogShell } from "@/components/shared/form-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { useDialogState } from "@/hooks/use-dialog-state";
import { createSkillAction, deleteSkillAction, setSkillLevelAction, updateSkillAction } from "../actions";
import { averageLevel, focusSkills, groupByCategory, setSkillLevel, skillGap, targetProgress } from "../lib/skills";
import type { SkillGrowth } from "../lib/growth";
import { levelLabels, type SkillLevel, type UserSkill } from "../types";
import { EvidencePanel } from "./evidence-panel";
import { LearningGoals } from "./learning-goals";
import { LevelPicker } from "./level-picker";
import { SkillFormDialog } from "./skill-form-dialog";

type DialogTarget = { type: "create" } | { type: "edit"; skill: UserSkill } | { type: "delete"; skill: UserSkill } | { type: "evidence"; skill: UserSkill };

/**
 * Everything on this page is derived from one list of skills, so any
 * change (add, edit, delete, level click) updates every stat, meter and
 * the focus list in the same render.
 */
interface SkillTrackerProps {
  /** Fetched on the server; refreshed after each Server Action. */
  skills: UserSkill[];
  growth: SkillGrowth;
}

export function SkillTracker({ skills: serverSkills, growth }: SkillTrackerProps) {
  // Level clicks update instantly (optimistic), then the server confirms.
  const [skills, setOptimisticLevel] = useOptimistic(serverSkills, (list: UserSkill[], change: { id: string; level: SkillLevel }) =>
    setSkillLevel(list, change.id, change.level),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dialog = useDialogState<DialogTarget>();
  const target = dialog.target;

  const atTarget = skills.filter((s) => skillGap(s) === 0).length;
  const progress = targetProgress(skills);
  const focus = focusSkills(skills);
  const otherNames = (exceptId?: string) => skills.filter((s) => s.id !== exceptId).map((s) => s.name);

  const evidenceCount = (id: string) => growth.evidence.filter((e) => e.skillId === id).length;

  function setLevel(id: string, level: SkillLevel) {
    startTransition(async () => {
      setOptimisticLevel({ id, level });
      const result = await setSkillLevelAction(id, level);
      if (!result.ok) setError(result.message ?? "Couldn't update the level.");
    });
  }

  async function deleteSkill(id: string) {
    const result = await deleteSkillAction(id);
    if (!result.ok) setError(result.message ?? "Couldn't delete the skill.");
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={() => dialog.open({ type: "create" })}>
          <Plus /> Add skill
        </Button>
      </div>

      <InlineAlert message={error} onDismiss={() => setError(null)} />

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
              <Button size="sm" onClick={() => dialog.open({ type: "create" })}>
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
                        {evidenceCount(s.id) > 0 && (
                          <button
                            type="button"
                            onClick={() => dialog.open({ type: "evidence", skill: s })}
                            className="flex items-center gap-0.5 rounded font-mono text-xs text-subtle-foreground hover:text-foreground"
                            aria-label={`Evidence for ${s.name}: ${evidenceCount(s.id)}`}
                          >
                            <FileCheck className="size-3" aria-hidden /> {evidenceCount(s.id)}
                          </button>
                        )}
                        <LevelPicker skillName={s.name} level={s.level} target={s.target} onChange={(level) => setLevel(s.id, level)} />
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
                            <DropdownMenuItem onSelect={() => dialog.open({ type: "edit", skill: s })}>
                              <Pencil /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => dialog.open({ type: "evidence", skill: s })}>
                              <FileCheck /> Evidence
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => dialog.open({ type: "delete", skill: s })}>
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

      <LearningGoals goals={growth.learningGoals} skills={skills} />

      <DialogShell
        open={dialog.isOpen("evidence")}
        onOpenChange={(open) => !open && dialog.close()}
        title={`Evidence${target?.type === "evidence" ? `: ${target.skill.name}` : ""}`}
        description="Projects, problems or links that back up your level."
      >
        {target?.type === "evidence" && <EvidencePanel skillId={target.skill.id} growth={growth} onClose={dialog.close} />}
      </DialogShell>
      <SkillFormDialog
        open={dialog.isOpen("create") || dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        skill={target?.type === "edit" ? target.skill : undefined}
        otherNames={otherNames(target?.type === "edit" ? target.skill.id : undefined)}
        onSave={(values) => (target?.type === "edit" ? updateSkillAction(target.skill.id, values) : createSkillAction(values))}
      />
      <ConfirmDialog
        open={dialog.isOpen("delete")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Delete skill?"
        description={
          target?.type === "delete" && (
            <>
              <span className="font-medium text-foreground">{target.skill.name}</span> will be permanently deleted. This can&apos;t be undone.
            </>
          )
        }
        confirmLabel="Delete skill"
        destructive
        onConfirm={() => (target?.type === "delete" ? deleteSkill(target.skill.id) : undefined)}
      />
    </div>
  );
}

