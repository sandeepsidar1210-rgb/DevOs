import type { Metadata } from "next";
import { Check, Eye, GitBranch, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { getModule } from "@/config/modules";

const appModule = getModule("github");

export const metadata: Metadata = { title: appModule.title };

const willRead = ["Your public profile (username, avatar)", "Repository names, languages and stars", "Contribution counts per day", "Commit and pull request activity"];
const willNot = ["Write to, delete or fork any repository", "Read the source code of private repositories", "Post anything on your behalf"];

/**
 * Pre-connection state. We deliberately show no numbers here: sample GitHub
 * stats would look like a real integration. The heatmap below is a
 * decorative, empty grid.
 */
export default function GitHubPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />

      <Card className="items-center gap-0 px-6 py-10 text-center shadow-none">
        <div className="grid size-12 place-items-center rounded-xl border bg-muted/50">
          <GitBranch className="size-5 text-muted-foreground" aria-hidden />
        </div>
        <h2 className="mt-4 text-base font-medium">Connect your GitHub account</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          DevOS will sync your contributions in the background, so this page loads instantly and stays within GitHub&apos;s rate limits.
        </p>
        <Button className="mt-5" disabled>
          <GitBranch /> Connect GitHub
        </Button>
        <p className="mt-2 text-xs text-subtle-foreground">Available in Milestone {appModule.milestone}, after sign-in (Milestone 4).</p>

        {/* Decorative preview of the contribution heatmap — intentionally empty. */}
        <div aria-hidden className="mt-8 grid w-full max-w-xl grid-flow-col grid-rows-7 gap-[3px] opacity-60">
          {Array.from({ length: 7 * 26 }, (_, i) => (
            <span key={i} className="aspect-square rounded-[2px] bg-muted" />
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <SectionCard title="What you'll see" description="Once connected">
          <ul className="space-y-2">
            {appModule.plannedFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
        </SectionCard>
        <SectionCard title="What DevOS will read" description="Read-only access" action={<Eye className="size-4 text-subtle-foreground" aria-hidden />}>
          <ul className="space-y-2">
            {willRead.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
        </SectionCard>
        <SectionCard title="What DevOS will never do" description="Your code stays yours" action={<ShieldCheck className="size-4 text-subtle-foreground" aria-hidden />}>
          <ul className="space-y-2">
            {willNot.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                <X className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
