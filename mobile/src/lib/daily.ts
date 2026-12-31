import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { reads, writes, type Changes, type Daily } from "../../../shared/daily";
import { auth, baseURL, me } from "./session";

class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function request(client: QueryClient, owner: string, path: string, body?: unknown, signal?: AbortSignal) {
  const cookie = await auth.getCookie();
  if (!cookie || client.getQueryData(me.queryKey)?.id !== owner) throw new RequestError("Please sign in again.", 401);
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, (path === "repository" || path === "github" || path === "practice") && body ? 120000 : 25000);
  signal?.addEventListener("abort", abort);
  try {
    if (signal?.aborted) abort();
    const response = await fetch(baseURL + "/api/v1/" + path, {
      method: body ? "POST" : "GET", credentials: "omit", redirect: "error", signal: controller.signal,
      headers: { "X-DevOS-DSA": "15", cookie, Accept: "application/json", ...(body ? { "Content-Type": "application/json", "X-DevOS-Client": "native" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401 && client.getQueryData(me.queryKey)?.id === owner) {
      await client.cancelQueries({ queryKey: me.queryKey });
      client.setQueryData(me.queryKey, null);
      client.removeQueries({ predicate: q => q.queryKey[1] === owner });
      throw new RequestError("Please sign in again.", 401);
    }
    const json = await response.json();
    if (!response.ok) throw new RequestError(json?.error?.message ?? "DevOS couldn't finish this request. Try again.", response.status);
    return json;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError("Check your connection and try again.", 0);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export function useDaily<K extends keyof Daily>(name: K, date?: string) {
  const client = useQueryClient();
  const owner = useQuery(me).data?.id ?? "";
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return useQuery<Daily[K]>({
    queryKey: ["daily", owner, name, date ?? null],
    enabled: !!owner && focused,
    queryFn: async ({ signal }) => {
      const json = await request(client, owner, name + (date ? "?date=" + encodeURIComponent(date) : ""), undefined, signal);
      return reads[name].parse(json) as Daily[K];
    },
    retry: (count, error) => count === 0 && error instanceof RequestError && (error.status === 0 || error.status >= 500),
    refetchInterval: 60000,
    refetchOnWindowFocus: "always",
  });
}

export function useWrite<K extends keyof Changes>(name: K) {
  const client = useQueryClient();
  const owner = useQuery(me).data?.id ?? "";
  const lock = useRef(false);
  const mutation = useMutation({
    retry: false,
    mutationFn: async (change: Changes[K]) => {
      const input = writes[name].safeParse(change);
      if (!input.success) throw new Error("Check your date and enter whole minutes.");
      const result = await request(client, owner, name, input.data);
      if (result?.ok !== true) throw new Error("Refresh to check if your change was saved.");
    },
    onSettled: async () => {
      await Promise.all([name, "today", ...(name === "repository" ? ["practice", "dsa"] : name === "dsa" ? ["practice", "repository"] : [])].map(key => client.invalidateQueries({ queryKey: ["daily", owner, key] })));
    },
  });
  async function save(change: Changes[K], done?: () => void) {
    if (lock.current) return;
    lock.current = true;
    try {
      await mutation.mutateAsync(change);
      done?.();
    } catch {
      // The form keeps its draft and shows the mutation error.
    } finally {
      lock.current = false;
    }
  }
  return { save, busy: mutation.isPending, error: mutation.error?.message, reset: mutation.reset };
}

// Non-secret correlation key, stable through a form's retries.
export const formKey = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2).padEnd(12, "0");
