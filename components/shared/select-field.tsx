"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, fieldA11y } from "./form-field";

/** Radix Select can't use "" as a value, so "nothing picked" has its own. */
const NONE = "none";

interface SelectFieldProps {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  options: readonly { value: string; label: string }[];
  /** Label of an extra "nothing" option (its value is null). */
  noneLabel?: string;
  error?: string;
}

/** Labelled dropdown for dialog forms. */
export function SelectField({ id, label, value, onChange, options, noneLabel, error }: SelectFieldProps) {
  return (
    <FormField id={id} label={label} error={error} className="min-w-0">
      <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
        <SelectTrigger {...fieldA11y(id, error)} className="w-full min-w-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
