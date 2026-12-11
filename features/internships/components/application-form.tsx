"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormButtons } from "@/components/shared/form-dialog";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SelectField } from "@/components/shared/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import { saveApplicationAction } from "../actions";
import { applicationInputSchema } from "../lib/validation";
import { applicationStages, type Application, type ApplicationStage } from "../types";

export function ApplicationForm({ application, onDone }: { application?: Application; onDone: () => void }) {
  const form = useActionForm(
    {
      company: application?.company ?? "",
      role: application?.role ?? "",
      location: application?.location ?? "Remote",
      stage: (application?.stage ?? "Wishlist") as ApplicationStage,
      nextStep: application?.nextStep ?? "",
      url: application?.url ?? "",
      notes: application?.notes ?? "",
    },
    applicationInputSchema,
    onDone,
  );
  const { values, set, errors, pending } = form;

  const text = (key: "company" | "role" | "location" | "nextStep" | "url", label: string, placeholder: string) => (
    <FormField id={`app-${key}`} label={label} error={errors[key]}>
      <Input {...fieldA11y(`app-${key}`, errors[key])} value={values[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} autoFocus={key === "company"} />
    </FormField>
  );

  return (
    <form
      noValidate
      aria-busy={pending}
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.submit((v) => saveApplicationAction(application?.id ?? null, v));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {text("company", "Company", "e.g. Acme")}
        {text("role", "Role", "e.g. Backend intern")}
        {text("location", "Location", "e.g. Remote")}
        <SelectField
          id="app-stage"
          label="Stage"
          value={values.stage}
          onChange={(v) => set("stage", v as ApplicationStage)}
          options={applicationStages.map((s) => ({ value: s, label: s }))}
          error={errors.stage}
        />
      </div>
      {text("nextStep", "Next step (optional)", "e.g. Online test on Friday")}
      {text("url", "Job posting (optional)", "https://")}
      <FormField id="app-notes" label="Notes (optional)" error={errors.notes}>
        <Textarea {...fieldA11y("app-notes", errors.notes)} value={values.notes} onChange={(e) => set("notes", e.target.value)} rows={3} />
      </FormField>
      <InlineAlert message={form.formError} onDismiss={form.clearError} />
      <FormButtons pending={pending} label={application ? "Save changes" : "Add application"} onCancel={onDone} />
    </form>
  );
}
