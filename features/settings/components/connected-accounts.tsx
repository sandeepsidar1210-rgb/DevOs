"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, GitBranch, KeyRound, Link2, Loader2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SectionCard } from "@/components/shared/section-card";
import { authErrorMessage } from "@/features/auth/lib/errors";
import { forgetGitHubDataAction } from "@/features/github/actions";
import { authClient } from "@/lib/auth-client";
import { canUnlink } from "@/lib/auth/security-options";
import { formatShortDate } from "@/lib/format";
import type { LinkedAccount } from "../data/queries";

interface ConnectedAccountsProps {
  email: string;
  accounts: LinkedAccount[];
  githubEnabled: boolean;
  /** Result of a GitHub redirect, already turned into a message on the server. */
  notice: { kind: "success" | "error"; text: string } | null;
}

const providerInfo = {
  credential: { label: "Email & password", icon: KeyRound },
  github: { label: "GitHub", icon: GitBranch },
} as const;

/**
 * Sign-in methods for the signed-in user, with explicit GitHub linking.
 * The security checks (verified + matching email, no duplicates) happen in
 * Better Auth on the server; this component only starts the flow and shows
 * the outcome.
 */
export function ConnectedAccounts({ email, accounts, githubEnabled, notice }: ConnectedAccountsProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [, startTransition] = useTransition();

  const linked = accounts.map((a) => a.providerId);
  const hasGitHub = linked.includes("github");

  async function connectGitHub() {
    setError(null);
    setRedirecting(true);
    // Redirects to GitHub. Better Auth links on return only if GitHub's email is
    // verified and equals this account's email; otherwise it sends us back with ?error=.
    const { error: linkError } = await authClient.linkSocial({
      provider: "github",
      callbackURL: "/settings?linked=github",
      errorCallbackURL: "/settings",
    });
    if (linkError) {
      setRedirecting(false);
      setError(authErrorMessage(linkError));
    }
  }

  async function disconnectGitHub() {
    const github = accounts.find((a) => a.providerId === "github");
    if (!github) return;
    const { error: unlinkError } = await authClient.unlinkAccount({ accountId: github.id });
    if (unlinkError) return setError(authErrorMessage(unlinkError));
    const result = await forgetGitHubDataAction();
    if (!result.ok) setError(result.message ?? "GitHub is disconnected, but its synced data couldn't be deleted.");
    startTransition(() => router.refresh());
  }

  return (
    <SectionCard title="Sign-in methods" description={`Ways to sign in to ${email}`}>
      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`mb-4 rounded-lg border px-3 py-2 text-sm ${
            notice.kind === "success" ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {notice.text}
        </div>
      )}
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mb-4" />

      <ul className="divide-y rounded-lg border">
        {accounts.map((a) => {
          const info = providerInfo[a.providerId as keyof typeof providerInfo] ?? { label: a.providerId, icon: Link2 };
          const Icon = info.icon;
          return (
            <li key={a.providerId} className="flex items-center gap-3 px-4 py-3">
              <Icon className="size-4 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{info.label}</p>
                <p className="text-xs text-subtle-foreground">Connected {formatShortDate(a.linkedAt)}</p>
              </div>
              {a.providerId === "github" && canUnlink(linked, "github") ? (
                <Button variant="ghost" size="sm" onClick={() => setConfirmUnlink(true)}>
                  <Unlink /> Disconnect
                </Button>
              ) : (
                <CheckCircle2 className="size-4 text-success" aria-label="Connected" />
              )}
            </li>
          );
        })}

        {!hasGitHub && (
          <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
            <GitBranch className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">GitHub</p>
              <p className="text-xs text-subtle-foreground">
                {githubEnabled
                  ? `Your GitHub account's primary email must be ${email} and verified on GitHub.`
                  : "GitHub sign-in isn't configured on this server."}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={connectGitHub} disabled={!githubEnabled || redirecting}>
              {redirecting ? <Loader2 className="animate-spin" /> : <GitBranch />} Connect GitHub
            </Button>
          </li>
        )}
      </ul>

      <ConfirmDialog
        open={confirmUnlink}
        onOpenChange={setConfirmUnlink}
        title="Disconnect GitHub?"
        description="You'll no longer be able to sign in with GitHub. Your email and password keep working. The GitHub data synced to DevOS is deleted, and projects lose their repository links."
        confirmLabel="Disconnect"
        destructive
        onConfirm={disconnectGitHub}
      />
    </SectionCard>
  );
}
