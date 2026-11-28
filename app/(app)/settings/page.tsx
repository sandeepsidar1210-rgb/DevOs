import { Suspense } from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { linkResultMessage } from "@/features/auth/lib/errors";
import { ConnectedAccounts } from "@/features/settings/components/connected-accounts";
import { PreferencesForm } from "@/features/settings/components/preferences-form";
import { getLinkedAccounts } from "@/features/settings/data/queries";
import { isGitHubEnabled } from "@/lib/server/auth";
import { getCurrentUser } from "@/lib/server/current-user";
import { getPreferences } from "@/lib/server/preferences";
import { runtimeTimeZones, timeZoneLabel, timeZoneOptions } from "@/lib/settings/time-zones";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Settings" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Your account, sign-in methods and preferences." />
      <Suspense
        fallback={
          <div className="max-w-2xl space-y-6">
            <Skeleton className="h-56 rounded-xl" />
            <Skeleton className="h-96 rounded-xl" />
          </div>
        }
      >
        <SettingsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SettingsContent({ searchParams }: { searchParams: SearchParams }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fsettings");
  const [params, accounts, preferences] = await Promise.all([searchParams, getLinkedAccounts(user.id), getPreferences(user.id)]);
  const now = new Date();
  const timeZones = timeZoneOptions(runtimeTimeZones(), [preferences.timeZone]).map((value) => ({ value, label: timeZoneLabel(value, now) }));

  return (
    <div className="max-w-2xl space-y-6">
      <ConnectedAccounts
        email={user.email}
        accounts={accounts}
        githubEnabled={isGitHubEnabled()}
        notice={linkResultMessage({
          linked: typeof params.linked === "string" ? params.linked : null,
          error: typeof params.error === "string" ? params.error : null,
          // Only claim success if the database actually has the GitHub account.
          githubLinked: accounts.some((a) => a.providerId === "github"),
        })}
      />
      <PreferencesForm preferences={preferences} timeZones={timeZones} />
    </div>
  );
}
