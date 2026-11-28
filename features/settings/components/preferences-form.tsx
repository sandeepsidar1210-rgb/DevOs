"use client";

import { useMemo, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { Check, Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SectionCard } from "@/components/shared/section-card";
import { isValidTimeZone } from "@/lib/dates";
import { PREFERENCE_LIMITS, preferencesFormSchema, type Preferences } from "@/lib/settings/preferences";
import { timeZoneLabel } from "@/lib/settings/time-zones";
import { fieldErrors } from "@/lib/validation/zod";
import { savePreferencesAction } from "../actions";

export interface TimeZoneOption {
  value: string;
  label: string;
}

interface PreferencesFormProps {
  preferences: Preferences;
  /** Computed on the server, so server and client render the same list. */
  timeZones: TimeZoneOption[];
}

type Fields = {
  timeZone: string;
  targetCodingHours: string;
  targetDsaProblems: string;
  targetTasksShipped: string;
  targetLearningSessions: string;
};

function toFields(p: Preferences): Fields {
  return {
    timeZone: p.timeZone,
    targetCodingHours: String(p.targetCodingMinutes / 60),
    targetDsaProblems: String(p.targetDsaProblems),
    targetTasksShipped: String(p.targetTasksShipped),
    targetLearningSessions: String(p.targetLearningSessions),
  };
}

/** "" stays NaN so the schema reports "must be a number" instead of silently saving 0. */
function toNumber(value: string): number {
  return value.trim() === "" ? Number.NaN : Number(value);
}

// The browser's zone exists only on the client: null during server rendering.
const noSubscribe = () => () => {};
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
const serverZone = () => null;

/** Time zone + weekly targets. The server validates again before saving. */
export function PreferencesForm({ preferences, timeZones }: PreferencesFormProps) {
  const [fields, setFields] = useState(() => toFields(preferences));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const detected = useSyncExternalStore(noSubscribe, browserZone, serverZone);
  const suggestion = detected && isValidTimeZone(detected) && detected !== fields.timeZone ? detected : null;

  // Make sure the browser's zone is selectable even if the server's list spells it differently.
  const options = useMemo(
    () => (detected && isValidTimeZone(detected) && !timeZones.some((z) => z.value === detected) ? [...timeZones, { value: detected, label: timeZoneLabel(detected) }] : timeZones),
    [detected, timeZones],
  );

  function set<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
    setSaved(false);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const values = {
      timeZone: fields.timeZone,
      targetCodingHours: toNumber(fields.targetCodingHours),
      targetDsaProblems: toNumber(fields.targetDsaProblems),
      targetTasksShipped: toNumber(fields.targetTasksShipped),
      targetLearningSessions: toNumber(fields.targetLearningSessions),
    };
    const check = preferencesFormSchema.safeParse(values);
    if (!check.success) return setErrors(fieldErrors(check.error));
    setFormError(null);
    startTransition(async () => {
      const result = await savePreferencesAction(values);
      if (result.ok) return setSaved(true);
      if (result.fieldErrors) setErrors(result.fieldErrors);
      if (result.message) setFormError(result.message);
    });
  }

  const numberField = (key: Exclude<keyof Fields, "timeZone">, label: string, max: number, step = 1, hint?: string) => (
    <FormField id={`pref-${key}`} label={label} error={errors[key] || undefined} hint={hint ?? `0–${max}`}>
      <Input
        {...fieldA11y(`pref-${key}`, errors[key] || undefined, "hint")}
        type="number"
        inputMode={step === 1 ? "numeric" : "decimal"}
        min={0}
        max={max}
        step={step}
        value={fields[key]}
        onChange={(e) => set(key, e.target.value)}
        className="font-mono tabular-nums"
      />
    </FormField>
  );

  return (
    <SectionCard title="Preferences" description="Your time zone decides when your day starts. Targets drive Weekly progress on the dashboard.">
      <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-5">
        <InlineAlert message={formError} onDismiss={() => setFormError(null)} />

        <FormField id="pref-timeZone" label="Time zone" error={errors.timeZone || undefined} hint="“Today”, “this week” and streaks follow this zone.">
          <Select value={fields.timeZone} onValueChange={(v) => set("timeZone", v)}>
            <SelectTrigger {...fieldA11y("pref-timeZone", errors.timeZone || undefined, "hint")} className="w-full">
              {/* Explicit text: Radix only fills SelectValue after hydration, which would flash blank. */}
              <SelectValue>{options.find((z) => z.value === fields.timeZone)?.label ?? fields.timeZone}</SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              {options.map((z) => (
                <SelectItem key={z.value} value={z.value}>
                  {z.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {suggestion && (
            <button
              type="button"
              onClick={() => set("timeZone", suggestion)}
              className="mt-1 inline-flex w-fit items-center gap-1.5 rounded text-xs text-primary hover:underline"
            >
              <MapPin className="size-3" aria-hidden />
              Use this device&apos;s time zone: {timeZoneLabel(suggestion)}
            </button>
          )}
        </FormField>

        <fieldset className="grid gap-4">
          <legend className="mb-3 text-xs font-medium text-foreground">Weekly targets</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {numberField("targetCodingHours", "Coding hours", PREFERENCE_LIMITS.codingHoursMax, 0.5, `0–${PREFERENCE_LIMITS.codingHoursMax}, half hours allowed`)}
            {numberField("targetDsaProblems", "DSA problems", PREFERENCE_LIMITS.dsaProblemsMax)}
            {numberField("targetTasksShipped", "Project tasks shipped", PREFERENCE_LIMITS.tasksShippedMax)}
            {numberField("targetLearningSessions", "Learning days", PREFERENCE_LIMITS.learningSessionsMax, 1, "Days with learning time, 0–7")}
          </div>
        </fieldset>

        <div className="flex items-center justify-end gap-3">
          {saved && (
            <span role="status" className="inline-flex items-center gap-1 text-xs text-success">
              <Check className="size-3.5" aria-hidden /> Saved
            </span>
          )}
          <Button type="submit" size="sm" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Save preferences
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
