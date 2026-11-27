"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { GitBranch, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { authClient } from "@/lib/auth-client";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth/policy";
import { authErrorMessage } from "../lib/errors";

interface AuthFormProps {
  /** Validated, same-site path to go to afterwards (from the server). */
  next: string;
  githubEnabled: boolean;
  /** Error from a failed GitHub redirect, already turned into a message. */
  initialError?: string | null;
}

/**
 * Sign-in and sign-up forms. They call Better Auth's endpoints through the
 * auth client; Better Auth sets an httpOnly session cookie on success, then
 * we navigate and refresh so Server Components see the new session.
 */
export function SignInForm({ next, githubEnabled, initialError }: AuthFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (!email || !password) return setError("Enter your email and password.");
    setError(null);
    startTransition(async () => {
      const { error: authError } = await authClient.signIn.email({ email, password, rememberMe: true });
      if (authError) return setError(authErrorMessage(authError));
      router.replace(next);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-5">
      {githubEnabled && (
        <>
          <GitHubButton next={next} disabled={pending} onError={setError} />
          <Divider />
        </>
      )}
      <form onSubmit={onSubmit} noValidate aria-busy={pending} className="grid gap-4">
        <FormField id="email" label="Email">
          <Input {...fieldA11y("email")} name="email" type="email" autoComplete="email" required autoFocus />
        </FormField>
        <FormField id="password" label="Password">
          <Input {...fieldA11y("password")} name="password" type="password" autoComplete="current-password" required />
        </FormField>
        <InlineAlert message={error} onDismiss={() => setError(null)} />
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Sign in
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        No account yet?{" "}
        <Link href={next === "/" ? "/sign-up" : `/sign-up?next=${encodeURIComponent(next)}`} className="text-primary underline-offset-4 hover:underline">
          Create one
        </Link>
      </p>
    </div>
  );
}

export function SignUpForm({ next, githubEnabled, initialError }: AuthFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");

    // Instant checks; the server enforces the same rules (and the allowlist).
    const errors: Record<string, string> = {};
    if (!name) errors.name = "Enter your name.";
    else if (name.length > 60) errors.name = "Keep it under 60 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
    if (password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters.`;
    else if (password.length > PASSWORD_MAX) errors.password = `Use at most ${PASSWORD_MAX} characters.`;
    if (confirm !== password) errors.confirm = "Passwords don't match.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setError(null);
    startTransition(async () => {
      const { error: authError } = await authClient.signUp.email({ name, email, password });
      if (authError) return setError(authErrorMessage(authError));
      router.replace(next);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-5">
      {githubEnabled && (
        <>
          <GitHubButton next={next} disabled={pending} onError={setError} />
          <Divider />
        </>
      )}
      <form onSubmit={onSubmit} noValidate aria-busy={pending} className="grid gap-4">
        <FormField id="name" label="Name" error={fieldErrors.name}>
          <Input {...fieldA11y("name", fieldErrors.name)} name="name" autoComplete="name" required autoFocus />
        </FormField>
        <FormField id="email" label="Email" error={fieldErrors.email} hint="Must be on the DevOS allowlist.">
          <Input {...fieldA11y("email", fieldErrors.email, "hint")} name="email" type="email" autoComplete="email" required />
        </FormField>
        <FormField id="password" label="Password" error={fieldErrors.password} hint={`At least ${PASSWORD_MIN} characters.`}>
          <Input {...fieldA11y("password", fieldErrors.password, "hint")} name="password" type="password" autoComplete="new-password" required />
        </FormField>
        <FormField id="confirm" label="Confirm password" error={fieldErrors.confirm}>
          <Input {...fieldA11y("confirm", fieldErrors.confirm)} name="confirm" type="password" autoComplete="new-password" required />
        </FormField>
        <InlineAlert message={error} onDismiss={() => setError(null)} />
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Create account
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={next === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(next)}`} className="text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

function GitHubButton({ next, disabled, onError }: { next: string; disabled: boolean; onError: (message: string) => void }) {
  const [redirecting, setRedirecting] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled || redirecting}
      onClick={async () => {
        setRedirecting(true);
        // Better Auth redirects the browser to GitHub; on failure GitHub/Better Auth
        // send us back to errorCallbackURL with ?error=<code>.
        const { error } = await authClient.signIn.social({
          provider: "github",
          callbackURL: next,
          errorCallbackURL: `/sign-in${next === "/" ? "" : `?next=${encodeURIComponent(next)}`}`,
        });
        if (error) {
          setRedirecting(false);
          onError(authErrorMessage(error));
        }
      }}
    >
      {redirecting ? <Loader2 className="animate-spin" /> : <GitBranch />} Continue with GitHub
    </Button>
  );
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-subtle-foreground">
      <Separator className="flex-1" /> or with email <Separator className="flex-1" />
    </div>
  );
}
