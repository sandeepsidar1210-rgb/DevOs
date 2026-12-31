import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/github/push/route";
import { recoverPushes } from "./webhook";

vi.mock("./webhook", () => ({ recoverPushes: vi.fn() }));
const fixture = "test-only-invalid-production-value";
const request = (authorization?: string) => GET(new Request("https://example.org/api/v1/github/push", {
  headers: authorization ? { authorization } : {},
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("fails closed for missing or short configuration even with a matching header", async () => {
  for (const value of [undefined, "", "short"]) {
    vi.stubEnv("CRON_SECRET", value);
    expect((await request("Bearer " + value)).status).toBe(401);
  }
  expect(recoverPushes).not.toHaveBeenCalled();
});

it("rejects anonymous requests, wrong schemes and mismatched credentials", async () => {
  vi.stubEnv("CRON_SECRET", fixture);
  for (const value of [undefined, "Basic " + fixture, "Bearer " + fixture + "x"])
    expect((await request(value)).status).toBe(401);
  expect(recoverPushes).not.toHaveBeenCalled();
});

it("awaits recovery once for the configured bearer", async () => {
  vi.stubEnv("CRON_SECRET", fixture);
  const response = await request("Bearer " + fixture);
  expect(response.status).toBe(204);
  expect(await response.text()).toBe("");
  expect(recoverPushes).toHaveBeenCalledTimes(1);
});
