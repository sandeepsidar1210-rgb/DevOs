"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { authClient } from "@/lib/auth-client";

/**
 * Current user for *display* in the shell (name, email, avatar initial).
 * Reads the session through Better Auth's client. Never use this for
 * authorization: the server checks the session on every request.
 */
export function useSessionUser() {
  const { data, isPending } = authClient.useSession();
  const router = useRouter();
  const [signingOut, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      await authClient.signOut();
      router.replace("/sign-in");
      router.refresh();
    });
  }

  const user = data?.user ?? null;
  const initial = (user?.name || user?.email || "?").trim().charAt(0).toUpperCase();
  return { user, initial, isPending, signOut, signingOut };
}
