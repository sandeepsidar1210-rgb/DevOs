import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { getModule } from "@/config/modules";
import { ConversationList } from "@/features/mentor/components/conversation-list";
import { MentorChat } from "@/features/mentor/components/mentor-chat";
import { WeeklyInsight } from "@/features/mentor/components/weekly-insight";
import { isMentorConfigured } from "@/features/mentor/data/claude";
import { getConversation, getConversations, getInsight } from "@/features/mentor/data/queries";
import { getRemainingRequests } from "@/features/mentor/data/usage";
import { DAILY_REQUESTS } from "@/features/mentor/lib/mentor";
import { weekStart } from "@/features/reports/lib/aggregate";
import { isId } from "@/lib/validation/fields";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getUserToday } from "@/lib/server/preferences";

const appModule = getModule("mentor");

export const metadata: Metadata = { title: appModule.title };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** `?c=<id>` opens a conversation; without it, a new one. */
export default function MentorPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />
      <Suspense fallback={<Skeleton className="h-[34rem] rounded-xl" />}>
        <MentorContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MentorContent({ searchParams }: { searchParams: SearchParams }) {
  const userId = await getCurrentUserId();
  const [{ c }, { today }] = await Promise.all([searchParams, getUserToday(userId)]);
  const [conversation, conversations, insight, remaining] = await Promise.all([
    isId(c) ? getConversation(userId, c) : null,
    getConversations(userId),
    getInsight(userId, weekStart(today)),
    getRemainingRequests(userId),
  ]);
  const configured = isMentorConfigured();

  return (
    <div className="grid items-start gap-4 xl:grid-cols-3">
      <div className="min-w-0 xl:col-span-2">
        <MentorChat
          // A new-chat box starts clean again once its conversation exists.
          key={conversation?.id ?? `new-${conversations[0]?.id}`}
          conversationId={conversation?.id ?? null}
          initialMessages={conversation?.messages ?? []}
          configured={configured}
          remaining={remaining}
        />
      </div>
      <div className="min-w-0 space-y-4">
        <ConversationList conversations={conversations} currentId={conversation?.id ?? null} />
        <WeeklyInsight insight={insight} disabled={!configured || remaining === 0} />
        <SectionCard title="Privacy and limits">
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>
              {remaining} of {DAILY_REQUESTS} AI requests left today (resets at midnight UTC).
            </li>
            <li>Your messages go to Anthropic with a summary of your totals and the names of your projects, skills and DSA topics.</li>
            <li>Your name, email, notes, goals, companies and code are not included unless you type them.</li>
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
