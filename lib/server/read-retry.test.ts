import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { readDaily, writeDaily } from "./daily-api";
import { retryDatabaseRead } from "./read-retry";
import { buildErrorReport, reportError } from "./monitoring";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => vi.fn());
vi.mock("./current-user", () => ({ resolveSessionUser: session }));
const request = () => new Request("http://localhost:3000/api/v1/today");
const failure = (code = "ETIMEDOUT") => Object.assign(new Error("database password=private"), {
  name: "PrismaClientKnownRequestError", code, clientVersion: "7.10.1", meta: { modelName: "DsaUserProblem" },
});

beforeEach(() => {
  vi.stubEnv("DEVOS_ERROR_WEBHOOK_URL", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  session.mockReset().mockResolvedValue({ id: "owner" });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("read recovery", () => {
  it("retries the loader once with the same authenticated owner, without replaying session resolution", async () => {
    const read = vi.fn().mockRejectedValueOnce(failure()).mockResolvedValue({ solved: 4 });
    const result = await readDaily(request(), read);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ solved: 4 });
    expect(read.mock.calls).toEqual([["owner", undefined], ["owner", undefined]]);
    expect(session).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(vi.mocked(console.warn).mock.calls[0][0]).not.toContain("private");
  });

  it.each([
    ["Connection terminated due to connection timeout", "connect-timeout"],
    ["timeout exceeded when trying to connect", "pool-wait-timeout"],
  ])("retries a pg-pool timeout before dispatch exactly once (%s)", async (message, reason) => {
    const read = vi.fn().mockRejectedValueOnce(new Error(message)).mockResolvedValue(3);
    expect(await retryDatabaseRead(read)).toBe(3);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(reason));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("returns a generic 500 and logs the final failure when connectivity stays down", async () => {
    const read = vi.fn().mockRejectedValue(failure("P1001"));
    const result = await readDaily(request(), read);
    expect(read).toHaveBeenCalledTimes(2);
    expect(result.status).toBe(500);
    expect(await result.json()).toEqual({ error: { code: "INTERNAL" } });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("P1001"));
  });

  it.each([failure("P2002"), failure("P2024"), failure("P2034"), failure("ECONNRESET"),
    failure("ERR_TLS_CERT_ALTNAME_INVALID"), Object.assign(failure(), { syscall: "read" }),
    new Error("read timeout", { cause: { code: "ETIMEDOUT", syscall: "read" } }),
    new Error("Query read timeout")])("does not replay unrelated errors", async error => {
    const read = vi.fn().mockRejectedValue(error);
    await expect(retryDatabaseRead(read)).rejects.toBe(error);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("a possible session refresh is never replayed and a later request can recover", async () => {
    session.mockRejectedValueOnce(failure());
    const read = vi.fn().mockResolvedValue({ solved: 7 });
    expect((await readDaily(request(), read)).status).toBe(500);
    expect(read).not.toHaveBeenCalled();
    expect((await readDaily(request(), read)).status).toBe(200);
    expect(session).toHaveBeenCalledTimes(2);
  });

  it("never repeats a write that committed before its acknowledgement was lost", async () => {
    let writes = 0;
    const save = vi.fn(async () => {
      writes++;
      throw failure();
    });
    const post = new Request(request(), { method: "POST", body: "{}", headers: {
      "content-type": "application/json", "x-devos-client": "native",
    } });
    const response = await writeDaily(post, z.strictObject({}), save);
    expect(response.status).toBe(500);
    expect(writes).toBe(1);
    expect(console.warn).not.toHaveBeenCalled();
  });
});

describe("database error privacy", () => {
  it("keeps useful stack locations and structured metadata without driver messages, URLs or query inputs", async () => {
    const error = Object.assign(failure("P1001"), {
      cause: { code: "ETIMEDOUT", message: "Bearer hidden" },
      meta: { modelName: "DsaUserProblem", query: "SELECT hidden", params: ["sensitive"] },
      stack: "Prisma error: postgresql://db-host/db?key=hidden\n    at run (C:\\Users\\sensitive\\devos\\queries.ts:64:23)\n" +
        "    at next (https://example.org/bad.js?token=hidden:3:1)\n    at db (/home/person/app/db.ts:10:4)",
    });
    const fetcher = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("DEVOS_ERROR_WEBHOOK_URL", "https://example.org/hook");
    await reportError(error, { source: "api:daily", path: "/api/v1/today?filter=sensitive" });
    const line = vi.mocked(console.error).mock.calls[0][0];
    const body = fetcher.mock.calls[0][1].body;
    expect(line + body).not.toMatch(/private|sensitive|hidden|db-host|person|postgres|SELECT|Bearer|filter=|bad\.js/);
    expect(JSON.parse(line)).toMatchObject({
      code: "P1001", modelName: "DsaUserProblem", clientVersion: "7.10.1", causeCode: "ETIMEDOUT",
      stack: ["queries.ts:64:23", "db.ts:10:4"],
    });
    expect(JSON.parse(body)).not.toHaveProperty("stack");
  });

  it("retains the nested driver code but discards arbitrary metadata", () => {
    const report = buildErrorReport({ ...failure(), meta: {
      modelName: "user?token=hidden", driverAdapterError: { cause: { originalCode: "08006", detail: "hidden" } },
    } }, { source: "api:daily" });
    expect(report.causeCode).toBe("08006");
    expect(JSON.stringify(report)).not.toContain("hidden");
  });
});
