import type { Metadata } from "next";
import { ArrowUp, Bot, Database, KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { getModule } from "@/config/modules";

const appModule = getModule("mentor");

export const metadata: Metadata = { title: appModule.title };

const examplePrompts = [
  "What should I focus on this week?",
  "Which DSA topics am I neglecting?",
  "Am I ready for internship interviews?",
  "Review my project progress",
];

const howItWorks = [
  { icon: Database, title: "Grounded in your data", body: "The mentor reads a summary of your DevOS stats — not your code — so advice is specific to you." },
  { icon: KeyRound, title: "Server-side only", body: "Requests to Claude run on the server. The API key never reaches your browser." },
  { icon: ShieldCheck, title: "You stay in control", body: "Usage limits per user, and conversations you can delete at any time." },
];

/**
 * Pre-launch state of the chat. The layout matches the real chat so the
 * Milestone 9 work is mostly wiring, but nothing here pretends to answer.
 */
export default function MentorPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="min-h-[28rem] gap-0 p-0 shadow-none xl:col-span-2">
          <div className="flex flex-1 flex-col justify-center">
            <EmptyState
              icon={Bot}
              title="Your mentor isn't switched on yet"
              description={`The AI mentor arrives in Milestone ${appModule.milestone}. Here are the kinds of questions it will answer:`}
            />
            <ul className="mx-auto flex max-w-lg flex-wrap justify-center gap-2 px-6 pb-8">
              {examplePrompts.map((p) => (
                <li key={p} className="rounded-full border bg-muted/40 px-3 py-1 text-xs text-muted-foreground">
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t p-3">
            <div className="flex items-center gap-2 rounded-lg border bg-input/20 px-3 py-2">
              <input
                disabled
                aria-label="Message the AI mentor (not available yet)"
                placeholder="Ask your mentor… (available in Milestone 9)"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-subtle-foreground disabled:cursor-not-allowed"
              />
              <Button size="icon-sm" disabled aria-label="Send">
                <ArrowUp />
              </Button>
            </div>
          </div>
        </Card>

        <SectionCard title="How it will work">
          <ul className="space-y-5">
            {howItWorks.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3">
                <div className="grid size-8 shrink-0 place-items-center rounded-lg border bg-muted/50">
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                </div>
                <div>
                  <p className="text-sm font-medium">{title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
