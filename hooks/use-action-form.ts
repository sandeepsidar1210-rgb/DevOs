import { useState, useTransition } from "react";
import type { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { fieldErrors } from "@/lib/validation/zod";

/**
 * Shared behaviour of dialog forms: validate with the action's own schema,
 * run the Server Action, and show its errors. `onDone` runs on success.
 */
export function useActionForm<V extends Record<string, unknown>>(initial: V, schema: z.ZodType, onDone: () => void) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof V>(key: K, value: V[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function submit(save: (values: V) => Promise<ActionResult>) {
    const check = schema.safeParse(values);
    if (!check.success) return setErrors(fieldErrors(check.error));
    setFormError(null);
    startTransition(async () => {
      const result = await save(values);
      if (result.ok) return onDone();
      if (result.fieldErrors) setErrors(result.fieldErrors);
      else setFormError(result.message ?? "Couldn't save. Please try again.");
    });
  }

  return { values, set, errors, formError, clearError: () => setFormError(null), pending, submit };
}
