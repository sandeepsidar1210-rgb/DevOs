import "server-only";
import { z } from "zod";
import { resolveSessionUser } from "./current-user";
import { notFound, saveFailed, writeConflict, type ActionResult } from "./action-result";
import { duplicate, staleEdit } from "./daily-write";
import { reportError } from "./monitoring";
import { retryDatabaseRead } from "./read-retry";

const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, code: string, message?: string) =>
  Response.json({ error: { code, message } }, { status, headers });

export async function authenticated(request: Request, run: (userId: string) => Promise<Response>) {
  // Let Next interrupt prerendering before entering application error handling.
  const requestHeaders = request.headers;
  try {
    const user = await resolveSessionUser(requestHeaders);
    if (!user) return fail(401, "UNAUTHENTICATED");
    return await run(user.id);
  } catch (error) {
    void reportError(error, { source: "api:daily" });
    return fail(500, "INTERNAL");
  }
}

const dated = z.strictObject({ date: z.iso.date().refine(value => value >= "2000-01-01" && value < "9999-01-01").optional() });
export function readDaily(request: Request, load: (userId: string, date?: string) => Promise<unknown>, acceptsDate = false) {
  return authenticated(request, async userId => {
    const params = new URL(request.url).searchParams;
    const parsed = dated.safeParse(Object.fromEntries(params));
    if (!parsed.success || params.size > (acceptsDate ? 1 : 0)) return fail(400, "INVALID_QUERY");
    const data = await retryDatabaseRead(() => load(userId, parsed.data.date));
    return Response.json(data, { headers });
  });
}

export function writeDaily<T>(request: Request, schema: z.ZodType<T>, save: (userId: string, input: T) => Promise<ActionResult & { status?: number }>, allowWeb = false) {
  return authenticated(request, async userId => {
    // Native sends an explicit non-simple header. No CORS opt-in. Browser
    // requests must also come from the configured first-party origin.
    const h = request.headers;
    const origin = h.get("origin");
    const trusted = process.env.BETTER_AUTH_URL;
    const web = allowWeb && h.get("x-devos-client") === "web" && !!origin && h.get("sec-fetch-site") === "same-origin";
    if ((!web && h.get("x-devos-client") !== "native") || (h.has("sec-fetch-site") && h.get("sec-fetch-site") !== "same-origin") ||
        (origin !== null && (!trusted || origin !== new URL(trusted).origin))) return fail(403, "FORBIDDEN");
    if (h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return fail(415, "JSON_REQUIRED");
    if (new URL(request.url).search) return fail(400, "INVALID_QUERY");
    const limit = 32 * 1024;
    const reader = request.body?.getReader();
    if (!reader) return fail(400, "INVALID_JSON");
    const decoder = new TextDecoder();
    let raw = "", size = 0;
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.length;
      if (size > limit) {
        await reader.cancel();
        return fail(413, "TOO_LARGE");
      }
      raw += decoder.decode(next.value, { stream: true });
    }
    let body: unknown;
    try { body = JSON.parse(raw + decoder.decode()); }
    catch { return fail(400, "INVALID_JSON"); }
    const input = schema.safeParse(body);
    if (!input.success) return fail(422, "INVALID_INPUT", "Check your fields and use a valid calendar date.");
    const result = await save(userId, input.data);
    if (result.ok) return Response.json({ ok: true }, { headers });
    if (result.status) return fail(result.status, "SERVICE_ERROR", result.message);
    if (result === notFound) return fail(404, "NOT_FOUND", result.message);
    if (result === saveFailed) return fail(500, "INTERNAL", result.message);
    if (result === staleEdit || result === duplicate || result === writeConflict)
      return fail(409, result === duplicate ? "DUPLICATE" : "CONFLICT", result.message);
    return fail(422, "INVALID_INPUT", result.message ?? Object.values(result.fieldErrors ?? {})[0]);
  });
}
