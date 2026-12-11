"use client";

import { useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SectionCard } from "@/components/shared/section-card";
import { generateInsightAction } from "../actions";

export function WeeklyInsight({ insight, disabled }: { insight: string | null; disabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <SectionCard title="This week's insight">
      <div className="space-y-3">
        {insight ? <p className="text-sm break-words whitespace-pre-wrap">{insight}</p> : <p className="text-sm text-muted-foreground">A short review of your week and what to do next.</p>}
        <InlineAlert message={error} onDismiss={() => setError(null)} />
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || pending}
          onClick={() =>
            startTransition(async () => {
              const result = await generateInsightAction();
              setError(result.ok ? null : (result.message ?? "Couldn't write the insight."));
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Sparkles />} {insight ? "Write again" : "Write insight"}
        </Button>
      </div>
    </SectionCard>
  );
}
