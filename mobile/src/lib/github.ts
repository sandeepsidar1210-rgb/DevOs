import { useCallback, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { githubChange, githubSnapshot, githubFeed } from "../../../shared/github";
import { request } from "./daily";
import { auth, me } from "./session";

export function useGitHub() {
  const client = useQueryClient();
  const owner = useQuery(me).data?.id ?? "";
  return useQuery({
    queryKey: ["github", owner],
    enabled: !!owner, retry: false, staleTime: 30000,
    queryFn: async ({ signal }) => githubSnapshot.parse(await request(client, owner, "github", undefined, signal)),
  });
}

export function useFeed(link: string, syncedAt: string | null, repositoryId?: string) {
  const client = useQueryClient();
  const owner = useQuery(me).data?.id ?? "";
  return useQuery({
    queryKey: ["githubFeed", owner, link, syncedAt, repositoryId],
    enabled: !!owner && !!link, staleTime: 90000, retry: false,
    queryFn: async ({ signal }) => githubFeed.parse(await request(client, owner,
      "github/recent" + (repositoryId ? "?repositoryId=" + encodeURIComponent(repositoryId) : ""), undefined, signal)),
  });
}

export function useGitHubActions() {
  const client = useQueryClient();
  const owner = useQuery(me).data?.id ?? "";
  const github = useGitHub();
  const refetch = github.refetch;
  useFocusEffect(useCallback(() => { void refetch(); }, [refetch]));
  const pending = useRef(false);
  const mutation = useMutation({
    retry: false,
    mutationFn: async (action: "link" | "disconnect" | "sync") => {
      const state = github.data;
      if (!owner || !state) throw new Error("Refresh your account first.");
      if (action === "link") {
        const callback = "com.devos.mobile:///github";
        const result = await auth.linkSocial({ provider: "github", callbackURL: callback, errorCallbackURL: callback });
        if (result.error || !(await refetch()).data?.accountId)
          throw new Error("Connection incomplete. Use a GitHub account with the same verified email, then try again.");
        // First sync follows a confirmed server link, never a deep-link parameter.
      }
      if (action === "disconnect") {
        if (!state.canDisconnect || !state.accountId) throw new Error("Keep at least one sign-in method.");
        const result = await auth.unlinkAccount({ accountId: state.accountId });
        if (result.error) throw new Error("Unable to disconnect. Check your sign-in methods.");
        client.removeQueries({ queryKey: ["githubFeed", owner] });
      }
      const body = githubChange.parse({ op: action === "disconnect" ? "forget" : "sync" });
      await request(client, owner, "github", body);
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: ["github", owner] });
    },
  });
  return {
    github, busy: mutation.isPending, error: mutation.error?.message,
    run: (action: "link" | "disconnect" | "sync") => {
      if (pending.current) return;
      pending.current = true;
      void mutation.mutateAsync(action).catch(() => {}).finally(() => { pending.current = false; });
    },
  };
}
