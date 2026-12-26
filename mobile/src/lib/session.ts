import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { queryOptions } from "@tanstack/react-query";
import { profileSchema } from "../../../shared/profile";
import { apiOrigin } from "./origin";

const local = __DEV__ || process.env.EXPO_PUBLIC_DEVOS_QA === "1";
export const baseURL = apiOrigin(process.env.EXPO_PUBLIC_API_URL ?? (local ? "http://localhost:3000" : undefined), local);
export const auth = createAuthClient({
  baseURL,
  plugins: [expoClient({
    scheme: "com.devos.mobile",
    storagePrefix: "devos_" + baseURL.replace(/[^a-zA-Z0-9.-]/g, "_"),
    storage: SecureStore,
    disableCache: true,
  })],
});

export const me = queryOptions({
  queryKey: ["me"],
  retry: false,
  staleTime: 30_000,
  async queryFn({ signal }) {
    const cookie = await auth.getCookie();
    if (!cookie) return null;
    const response = await fetch(baseURL + "/api/v1/me", {
      headers: { cookie, Accept: "application/json" },
      credentials: "omit", redirect: "error", signal,
    });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error("Profile unavailable");
    return profileSchema.parse(await response.json());
  },
});
