"use client";

import { useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Info, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SegmentedControl } from "@/components/shared/segmented-control";
import type { ActionResult } from "@/lib/action-result";
import { fieldErrors } from "@/lib/validation/zod";
import { addAttemptAction, logProblemAction, updateAttemptAction, updateProblemAction } from "../actions";
import { findTrackedProblem, knownTopics } from "../lib/problems";
import { detectPlatform, parseProblemUrl, titleFromSlug } from "../lib/urls";
import { attemptSchema, DSA_LIMITS, logProblemSchema, parseProblemDetails } from "../lib/validation";
import { attemptOutcomes, difficulties, platforms, type AttemptEntry, type AttemptOutcome, type Difficulty, type Platform, type UserProblem } from "../types";

type Errors = Record<string, string>;

// ─── Shared pieces ──────────────────────────────────────────────────────────

/** "" stays NaN so validation says "enter a number" instead of saving 0. */
const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));
/** "Arrays, Hash Map" → ["Arrays", "Hash Map"] (normalised again by the schema). */
const splitTopics = (value: string) => value.split(",");

function useSubmit(onSaved: () => void) {
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  /** `shown`: the fields currently on screen. An error for any other field goes to the form alert, so it's never invisible. */
  function submit(check: { success: true } | { success: false; error: Parameters<typeof fieldErrors>[0] }, save: () => Promise<ActionResult>, shown: string[]) {
    const hiddenError = (fe: Errors) => Object.entries(fe).find(([k, v]) => v && !shown.includes(k.split(".")[0]))?.[1] ?? null;
    if (!check.success) {
      const fe = fieldErrors(check.error);
      setErrors(fe);
      return setFormError(hiddenError(fe));
    }
    setFormError(null);
    startTransition(async () => {
      const result = await save();
      if (result.ok) return onSaved();
      const fe = result.fieldErrors ?? {};
      setErrors(fe);
      setFormError(result.message ?? hiddenError(fe));
    });
  }
  const clear = (key: string) => setErrors((e) => ({ ...e, [key]: "" }));
  return { errors, formError, setFormError, pending, submit, clear };
}

function DialogShell({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: ReactNode; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function Footer({ pending, label, onCancel }: { pending: boolean; label: string; onCancel: () => void }) {
  return (
    <DialogFooter className="pt-2">
      <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" size="sm" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {label}
      </Button>
    </DialogFooter>
  );
}

function ChoiceSelect<T extends string>({ id, value, options, onChange, error, disabled }: { id: string; value: T; options: readonly T[]; onChange: (v: T) => void; error?: string; disabled?: boolean }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)} disabled={disabled}>
      <SelectTrigger {...fieldA11y(id, error)} className="w-full">
        <SelectValue>{value}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Comma-separated topics + one-click suggestions from the user's own topics. */
function TopicsField({ value, onChange, suggestions, error }: { value: string; onChange: (v: string) => void; suggestions: string[]; error?: string }) {
  const chosen = new Set(splitTopics(value).map((t) => t.trim().toLowerCase()));
  const offered = suggestions.filter((s) => !chosen.has(s.toLowerCase())).slice(0, 10);
  const add = (topic: string) => {
    const parts = splitTopics(value).map((t) => t.trim()).filter(Boolean);
    onChange([...parts, topic].join(", "));
  };
  return (
    <FormField id="dsa-topics" label="Topics" error={error} hint={`Comma-separated, up to ${DSA_LIMITS.topicsMax}`}>
      <Input {...fieldA11y("dsa-topics", error, "hint")} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Arrays, Hash Map" />
      {offered.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Suggested topics">
          {offered.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => add(t)}
              className="inline-flex items-center gap-0.5 rounded border bg-muted/40 px-1.5 py-px text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Plus className="size-2.5" aria-hidden /> {t}
            </button>
          ))}
        </div>
      )}
    </FormField>
  );
}

const outcomeOptions = attemptOutcomes.map((o) => ({ value: o, label: o }));

function AttemptFields({
  values,
  set,
  errors,
  today,
}: {
  values: { date: string; timeMinutes: string; outcome: AttemptOutcome };
  set: (key: "date" | "timeMinutes" | "outcome", value: string) => void;
  errors: Errors;
  today: string;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="dsa-date" label="Date" error={errors.date || undefined}>
          <Input {...fieldA11y("dsa-date", errors.date || undefined)} type="date" min={DSA_LIMITS.earliestDate} max={today} value={values.date} onChange={(e) => set("date", e.target.value)} />
        </FormField>
        <FormField id="dsa-time" label="Time taken (minutes)" error={errors.timeMinutes || undefined}>
          <Input
            {...fieldA11y("dsa-time", errors.timeMinutes || undefined)}
            type="number"
            inputMode="numeric"
            min={0}
            max={DSA_LIMITS.timeMax}
            value={values.timeMinutes}
            onChange={(e) => set("timeMinutes", e.target.value)}
            className="font-mono tabular-nums"
          />
        </FormField>
      </div>
      <div className="grid gap-1.5">
        <span className="text-xs text-muted-foreground">Outcome</span>
        <SegmentedControl size="md" label="Outcome" options={outcomeOptions} value={values.outcome} onChange={(v) => set("outcome", v)} className="w-fit max-w-full flex-wrap" />
        {errors.outcome && (
          <p role="alert" className="text-xs text-destructive">
            {errors.outcome}
          </p>
        )}
      </div>
    </>
  );
}

// ─── Log a problem ──────────────────────────────────────────────────────────

interface LogProblemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  /** The user's problems: topic suggestions + "you already track this" hint. */
  problems: UserProblem[];
}

export function LogProblemDialog({ open, onOpenChange, today, problems }: LogProblemDialogProps) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} title="Log a problem" description="Paste the link to fill in the platform and title, or type them in.">
      <LogProblemForm today={today} problems={problems} onDone={() => onOpenChange(false)} />
    </DialogShell>
  );
}

function LogProblemForm({ today, problems, onDone }: { today: string; problems: UserProblem[]; onDone: () => void }) {
  const [values, setValues] = useState({
    platform: "LeetCode" as Platform,
    url: "",
    title: "",
    difficulty: "Medium" as Difficulty,
    topics: "",
    date: today,
    timeMinutes: "",
    outcome: "Solved" as AttemptOutcome,
  });
  const { errors, formError, setFormError, pending, submit, clear } = useSubmit(onDone);
  const suggestions = useMemo(() => knownTopics(problems), [problems]);

  function set(key: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    clear(key);
  }

  /** Pasting a link picks the platform and, if the title is still empty, proposes one. */
  function setUrl(url: string) {
    setValues((v) => {
      const platform = detectPlatform(url) ?? v.platform;
      const parsed = url.trim() ? parseProblemUrl(url, platform) : null;
      const proposed = parsed?.ok && parsed.slug && platform !== "Codeforces" ? titleFromSlug(parsed.slug) : "";
      return { ...v, url, platform, title: v.title.trim() === "" ? proposed : v.title };
    });
    clear("url");
  }

  // Same rule as the server (findTrackedProblem): is this a problem the user already tracks?
  const existing = useMemo(() => {
    const parsed = values.url.trim() ? parseProblemUrl(values.url, values.platform) : null;
    const urlSlug = parsed?.ok ? parsed.slug : null;
    if (!values.title.trim() && !urlSlug) return null;
    return findTrackedProblem(problems, { platform: values.platform, title: values.title.trim(), urlSlug });
  }, [values.url, values.platform, values.title, problems]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    // For a problem already tracked, its details aren't on screen and aren't used: don't send or validate what was typed there.
    const details = existing ? { difficulty: existing.difficulty, topics: [] as string[] } : { difficulty: values.difficulty, topics: splitTopics(values.topics) };
    const payload = { ...values, ...details, timeMinutes: toNumber(values.timeMinutes) };
    const shown = ["platform", "url", "title", "date", "timeMinutes", "outcome", ...(existing ? [] : ["difficulty", "topics"])];
    submit(logProblemSchema.safeParse(payload), () => logProblemAction(payload), shown);
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-4">
      <FormField id="dsa-url" label="Link (optional)" error={errors.url || undefined}>
        <Input {...fieldA11y("dsa-url", errors.url || undefined)} type="url" inputMode="url" value={values.url} onChange={(e) => setUrl(e.target.value)} placeholder="https://leetcode.com/problems/two-sum/" autoFocus />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <FormField id="dsa-platform" label="Platform" error={errors.platform || undefined}>
          <ChoiceSelect id="dsa-platform" value={values.platform} options={platforms} onChange={(v) => set("platform", v)} error={errors.platform || undefined} />
        </FormField>
        <FormField id="dsa-title" label="Title" error={errors.title || undefined}>
          <Input {...fieldA11y("dsa-title", errors.title || undefined)} value={values.title} onChange={(e) => set("title", e.target.value)} maxLength={DSA_LIMITS.titleMax + 20} placeholder="Two Sum" />
        </FormField>
      </div>

      {existing && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
          <span>
            You already track <span className="font-medium">{existing.title}</span>. This adds attempt #{existing.attempts.length + 1}; its details stay as
            they are (edit them from the problem log).
          </span>
        </p>
      )}

      {!existing && (
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <FormField id="dsa-difficulty" label="Difficulty" error={errors.difficulty || undefined}>
            <ChoiceSelect id="dsa-difficulty" value={values.difficulty} options={values.difficulty === "Unknown" ? [...difficulties, "Unknown"] as const : difficulties} onChange={(v) => set("difficulty", v)} error={errors.difficulty || undefined} />
          </FormField>
          <TopicsField value={values.topics} onChange={(v) => set("topics", v)} suggestions={suggestions} error={topicError(errors)} />
        </div>
      )}

      <AttemptFields values={values} set={set} errors={errors} today={today} />
      <InlineAlert message={formError} onDismiss={() => setFormError(null)} />
      <Footer pending={pending} label={existing ? "Add attempt" : "Log problem"} onCancel={onDone} />
    </form>
  );
}

/** "topics" or "topics.3" → one message for the topics field. */
const topicError = (errors: Errors) => Object.entries(errors).find(([k, v]) => k.startsWith("topics") && v)?.[1];

// ─── Edit a problem's details ───────────────────────────────────────────────

export function ProblemDetailsDialog({ open, onOpenChange, problem, problems }: { open: boolean; onOpenChange: (o: boolean) => void; problem?: UserProblem; problems: UserProblem[] }) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} title="Edit problem" description="Your own details for this problem. Other users' copies are never affected.">
      {problem && <ProblemDetailsForm problem={problem} problems={problems} onDone={() => onOpenChange(false)} />}
    </DialogShell>
  );
}

function ProblemDetailsForm({ problem, problems, onDone }: { problem: UserProblem; problems: UserProblem[]; onDone: () => void }) {
  const [values, setValues] = useState({ title: problem.title, difficulty: problem.difficulty, topics: problem.topics.join(", "), url: problem.url ?? "" });
  const { errors, formError, setFormError, pending, submit, clear } = useSubmit(onDone);
  const suggestions = useMemo(() => knownTopics(problems), [problems]);

  function set(key: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    clear(key);
  }

  // A link to a different problem moves this entry (and its attempts) to that problem; say so before saving.
  const parsedUrl = values.url.trim() ? parseProblemUrl(values.url, problem.platform) : null;
  const movesTo = parsedUrl?.ok && parsedUrl.slug && parsedUrl.slug !== problem.slug ? parsedUrl.slug : null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const payload = { ...values, topics: splitTopics(values.topics) };
    submit(parseProblemDetails(payload, problem.platform), () => updateProblemAction(problem.id, payload), ["title", "difficulty", "topics", "url"]);
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <FormField id="dsa-platform-fixed" label="Platform" hint="Part of the problem's identity">
          <Input id="dsa-platform-fixed" value={problem.platform} disabled aria-describedby="dsa-platform-fixed-hint" />
        </FormField>
        <FormField id="dsa-title" label="Title" error={errors.title || undefined}>
          <Input {...fieldA11y("dsa-title", errors.title || undefined)} value={values.title} onChange={(e) => set("title", e.target.value)} maxLength={DSA_LIMITS.titleMax + 20} autoFocus />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <FormField id="dsa-difficulty" label="Difficulty" error={errors.difficulty || undefined}>
          <ChoiceSelect id="dsa-difficulty" value={values.difficulty} options={values.difficulty === "Unknown" ? [...difficulties, "Unknown"] as const : difficulties} onChange={(v) => set("difficulty", v)} error={errors.difficulty || undefined} />
        </FormField>
        <TopicsField value={values.topics} onChange={(v) => set("topics", v)} suggestions={suggestions} error={topicError(errors)} />
      </div>
      <FormField id="dsa-url" label="Link (optional)" error={errors.url || undefined}>
        <Input {...fieldA11y("dsa-url", errors.url || undefined)} type="url" inputMode="url" value={values.url} onChange={(e) => set("url", e.target.value)} placeholder={`A ${problem.platform} link`} />
      </FormField>
      {movesTo && !errors.url && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
          <span>
            This link is for a different problem (<span className="font-mono">{movesTo}</span>). Saving moves this entry and its {problem.attempts.length}{" "}
            {problem.attempts.length === 1 ? "attempt" : "attempts"} to it.
          </span>
        </p>
      )}
      <InlineAlert message={formError} onDismiss={() => setFormError(null)} />
      <Footer pending={pending} label="Save changes" onCancel={onDone} />
    </form>
  );
}

// ─── Add or edit an attempt ─────────────────────────────────────────────────

interface AttemptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  problem?: UserProblem;
  /** Present when editing. */
  attempt?: AttemptEntry;
  today: string;
}

export function AttemptDialog({ open, onOpenChange, problem, attempt, today }: AttemptDialogProps) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} title={attempt ? "Edit attempt" : "Add attempt"} description={problem ? problem.title : ""}>
      {problem && <AttemptForm key={attempt?.id ?? "new"} problem={problem} attempt={attempt} today={today} onDone={() => onOpenChange(false)} />}
    </DialogShell>
  );
}

function AttemptForm({ problem, attempt, today, onDone }: { problem: UserProblem; attempt?: AttemptEntry; today: string; onDone: () => void }) {
  const [values, setValues] = useState({
    date: attempt?.date ?? today,
    timeMinutes: attempt ? String(attempt.timeMinutes) : "",
    outcome: attempt?.outcome ?? ("Solved" as AttemptOutcome),
  });
  const { errors, formError, setFormError, pending, submit, clear } = useSubmit(onDone);

  function set(key: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    clear(key);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const payload = { ...values, timeMinutes: toNumber(values.timeMinutes) };
    submit(attemptSchema.safeParse(payload), () => (attempt ? updateAttemptAction(attempt.id, payload) : addAttemptAction(problem.id, payload)), ["date", "timeMinutes", "outcome"]);
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-4">
      <AttemptFields values={values} set={set} errors={errors} today={today} />
      <InlineAlert message={formError} onDismiss={() => setFormError(null)} />
      <Footer pending={pending} label={attempt ? "Save changes" : "Add attempt"} onCancel={onDone} />
    </form>
  );
}
