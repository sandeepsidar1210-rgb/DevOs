import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard, AuthCardSkeleton } from "@/features/auth/components/auth-card";
import { SignUpForm } from "@/features/auth/components/auth-forms";
import { oauthErrorMessage } from "@/features/auth/lib/errors";
import { safeNextPath } from "@/lib/auth/policy";
import { isGitHubEnabled } from "@/lib/server/auth";
import { getCurrentUser } from "@/lib/server/current-user";

export const metadata: Metadata = { title: "Create account" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SignUpPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AuthCardSkeleton />}>
      <SignUpContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SignUpContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  if (await getCurrentUser()) redirect(next);

  return (
    <AuthCard title="Create your account" description="Sign-up is limited to emails on the DevOS allowlist.">
      <SignUpForm
        next={next}
        githubEnabled={isGitHubEnabled()}
        initialError={oauthErrorMessage(typeof params.error === "string" ? params.error : null)}
      />
    </AuthCard>
  );
}
