"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DialogShell, FormButtons } from "@/components/shared/form-dialog";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { SelectField } from "@/components/shared/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import { useDialogState } from "@/hooks/use-dialog-state";
import { cn } from "@/lib/utils";
import { deletePrepItemAction, savePrepItemAction, setPrepDoneAction } from "../actions";
import { prepInputSchema } from "../lib/validation";
import { prepAreas, type PrepArea, type PrepItem } from "../types";

type DialogTarget = { type: "create" } | { type: "edit"; item: PrepItem };

export function PrepChecklist({ items: serverItems }: { items: PrepItem[] }) {
  const [items, setOptimistic] = useOptimistic(serverItems, (list: PrepItem[], change: { id: string; done: boolean }) =>
    list.map((i) => (i.id === change.id ? { ...i, done: change.done } : i)),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dialog = useDialogState<DialogTarget>();
  const editing = dialog.target?.type === "edit" ? dialog.target.item : undefined;
  const done = items.filter((i) => i.done).length;

  function toggle(item: PrepItem) {
    startTransition(async () => {
      setOptimistic({ id: item.id, done: !item.done });
      const result = await setPrepDoneAction(item.id, !item.done);
      if (!result.ok) setError(result.message ?? "Couldn't update the item.");
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await deletePrepItemAction(id);
      if (!result.ok) setError(result.message ?? "Couldn't delete the item.");
    });
  }

  return (
    <SectionCard
      title="Preparation checklist"
      description={
        <span className="font-mono tabular-nums">
          {done} of {items.length} done
        </span>
      }
      action={
        <Button variant="outline" size="xs" onClick={() => dialog.open({ type: "create" })}>
          <Plus /> Add item
        </Button>
      }
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mb-3" />
      <div className="grid gap-6 md:grid-cols-2">
        {prepAreas.map((area) => {
          const areaItems = items.filter((i) => i.area === area);
          const areaDone = areaItems.filter((i) => i.done).length;
          return (
            <div key={area} className="min-w-0">
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="text-xs font-medium text-muted-foreground">{area}</h3>
                <span className="font-mono text-[11px] text-subtle-foreground tabular-nums">
                  {areaDone}/{areaItems.length}
                </span>
              </div>
              <ProgressBar
                value={(areaDone / Math.max(areaItems.length, 1)) * 100}
                label={`${area} progress`}
                tone={areaItems.length > 0 && areaDone === areaItems.length ? "success" : "primary"}
                className="mb-3"
              />
              <ul className="space-y-0.5">
                {areaItems.map((item) => (
                  <li key={item.id} className="flex items-center gap-1">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 text-sm">
                      <Checkbox checked={item.done} onCheckedChange={() => toggle(item)} aria-label={`Mark "${item.title}" ${item.done ? "not done" : "done"}`} />
                      <span className={cn("min-w-0 break-words", item.done && "text-subtle-foreground line-through")}>{item.title}</span>
                    </label>
                    <Button variant="ghost" size="icon-xs" aria-label={`Edit ${item.title}`} onClick={() => dialog.open({ type: "edit", item })}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-xs" aria-label={`Delete ${item.title}`} onClick={() => remove(item.id)}>
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <DialogShell
        open={dialog.isOpen("create") || dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        title={editing ? "Edit checklist item" : "Add checklist item"}
        description="One concrete thing to prepare."
      >
        <PrepForm key={editing?.id ?? "new"} item={editing} onDone={dialog.close} />
      </DialogShell>
    </SectionCard>
  );
}

function PrepForm({ item, onDone }: { item?: PrepItem; onDone: () => void }) {
  const form = useActionForm({ title: item?.title ?? "", area: (item?.area ?? "DSA") as PrepArea }, prepInputSchema, onDone);
  const { values, set, errors, pending } = form;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.submit((v) => savePrepItemAction(item?.id ?? null, v));
      }}
    >
      <FormField id="prep-title" label="Item" error={errors.title}>
        <Input {...fieldA11y("prep-title", errors.title)} value={values.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Practise two behavioural stories" autoFocus />
      </FormField>
      <SelectField id="prep-area" label="Area" value={values.area} onChange={(v) => set("area", v as PrepArea)} options={prepAreas.map((a) => ({ value: a, label: a }))} error={errors.area} />
      <InlineAlert message={form.formError} onDismiss={form.clearError} />
      <FormButtons pending={pending} label={item ? "Save changes" : "Add item"} onCancel={onDone} />
    </form>
  );
}
