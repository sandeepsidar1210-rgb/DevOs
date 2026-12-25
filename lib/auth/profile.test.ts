import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/v1/me/route";
import { proxy } from "@/proxy";
import { mobileAuth } from "./mobile";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth", () => ({ getAuth: () => auth }));
const base = "http://localhost:3000";
const auth = betterAuth({
  baseURL: base,
  // Better Auth skips origin validation under NODE_ENV=test unless explicitly enabled.
  advanced: { disableOriginCheck: false, disableCSRFCheck: false },
  secret: "unit-test-only-secret-0123456789abcdef",
  database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
  emailAndPassword: { enabled: true },
  ...mobileAuth,
});
const read = (cookie = "") => GET(new Request(base + "/api/v1/me?userId=someone-else", { headers: { cookie } }));
const post = (path: string, body: object, headers: Record<string,string>) =>
  auth.handler(new Request(base + "/api/auth/" + path, {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body),
  }));

it("returns JSON for missing sessions and still redirects signed-out web pages", async () => {
  expect(proxy(new NextRequest(base + "/api/v1/me")).headers.has("location")).toBe(false);
  const response = await read();
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: { code: "UNAUTHENTICATED" } });
  expect(proxy(new NextRequest(base + "/dsa")).headers.get("location")).toContain("/sign-in");
});

it("uses only the signed-in account for web and Expo and rejects revoked cookies", async () => {
  const credentials = { email: "m11@example.com", password: "demo-only-123456" };
  const user = await auth.api.signUpEmail({ body: { name: "Test", ...credentials } });
  for (const headers of [{ origin: base }, { "expo-origin": "com.devos.mobile://" }] as Record<string,string>[]) {
    const result = await post("sign-in/email", credentials, headers);
    expect(result.status).toBe(200);
    const cookie = result.headers.get("set-cookie")!.split(";")[0];
    const response = await read(cookie);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ id: user.user.id, email: credentials.email, name: "Test", image: null });
    expect((await post("sign-out", {}, { cookie, origin: "https://untrusted.example", "expo-origin": "com.devos.mobile://" })).status).toBe(403);
    expect((await post("sign-out", {}, { ...headers, cookie })).ok).toBe(true);
    expect((await read(cookie)).status).toBe(401);
  }

});
