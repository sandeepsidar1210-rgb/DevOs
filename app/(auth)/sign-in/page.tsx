import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard, AuthCardSkeleton } from "@/features/auth/components/auth-card";
import { SignInForm } from "@/features/auth/components/auth-forms";
import { oauthErrorMessage } from "@/features/auth/lib/errors";
import { safeNextPath } from "@/lib/auth/policy";
import { isGitHubEnabled } from "@/lib/server/auth";
import { getCurrentUser } from "@/lib/server/current-user";

export const metadata: Metadata = { title: "Sign in" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AuthCardSkeleton />}>
      <SignInContent searchParams={searchParams} />
    </Suspense>
  );
}

/** Request-time: reads the session cookie and the `?next=` / `?error=` params. */
async function SignInContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);

  // Already signed in with a valid session → go straight to the app.
  if (await getCurrentUser()) redirect(next);

  return (
    <AuthCard title="Sign in" description="Welcome back to your developer command center.">
      <SignInForm
        next={next}
        githubEnabled={isGitHubEnabled()}
        initialError={oauthErrorMessage(typeof params.error === "string" ? params.error : null)}
      />
    </AuthCard>
  );
}
