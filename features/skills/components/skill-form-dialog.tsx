"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import type { ActionResult } from "@/lib/action-result";
import { SKILL_LEVELS, SKILL_NAME_MAX, validateSkill, type SkillErrors, type SkillFormValues } from "../lib/validation";
import { levelLabels, skillCategories, type SkillCategory, type SkillLevel, type UserSkill } from "../types";

interface SkillFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  skill?: UserSkill;
  otherNames: string[];
  onSave: (values: SkillFormValues) => Promise<ActionResult<SkillErrors>>;
}

export function SkillFormDialog({ open, onOpenChange, skill, otherNames, onSave }: SkillFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{skill ? "Edit skill" : "Add skill"}</DialogTitle>
          <DialogDescription>Rate yourself honestly — the gap to your target drives what to focus on next.</DialogDescription>
        </DialogHeader>
        <SkillForm
          skill={skill}
          otherNames={otherNames}
          onCancel={() => onOpenChange(false)}
          onSave={onSave}
          onSaved={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

interface SkillFormProps {
  skill?: UserSkill;
  otherNames: string[];
  onSave: (values: SkillFormValues) => Promise<ActionResult<SkillErrors>>;
  onSaved: () => void;
  onCancel: () => void;
}

function SkillForm({ skill, otherNames, onSave, onSaved, onCancel }: SkillFormProps) {
  const [values, setValues] = useState<SkillFormValues>(() => ({
    name: skill?.name ?? "",
    category: skill?.category ?? "Languages",
    level: skill?.level ?? 1,
    target: skill?.target ?? 3,
  }));
  const [errors, setErrors] = useState<SkillErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof SkillFormValues>(key: K, value: SkillFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const check = validateSkill(values, otherNames);
    if (!check.ok) return setErrors(check.errors);
    setFormError(null);
    startTransition(async () => {
      const result = await onSave(values);
      if (result.ok) return onSaved();
      if (result.fieldErrors) setErrors(result.fieldErrors);
      if (result.message) setFormError(result.message);
    });
  }

  const levelSelect = (key: "level" | "target", label: string) => (
    <FormField id={`skill-${key}`} label={label} error={errors[key]}>
      <Select value={String(values[key])} onValueChange={(v) => set(key, Number(v) as SkillLevel)}>
        <SelectTrigger {...fieldA11y(`skill-${key}`, errors[key])} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SKILL_LEVELS.map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n} · {levelLabels[n]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-4">
      <FormField id="skill-name" label="Skill" error={errors.name}>
        <Input
          {...fieldA11y("skill-name", errors.name)}
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          maxLength={SKILL_NAME_MAX + 20}
          autoFocus
          placeholder="e.g. GraphQL"
        />
      </FormField>
      <FormField id="skill-category" label="Category" error={errors.category}>
        <Select value={values.category} onValueChange={(v) => set("category", v as SkillCategory)}>
          <SelectTrigger {...fieldA11y("skill-category", errors.category)} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {skillCategories.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        {levelSelect("level", "Current level")}
        {levelSelect("target", "Target level")}
      </div>
      <InlineAlert message={formError} onDismiss={() => setFormError(null)} />
      <DialogFooter className="pt-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {skill ? "Save changes" : "Add skill"}
        </Button>
      </DialogFooter>
    </form>
  );
}
