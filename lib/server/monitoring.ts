// No "server-only" import: instrumentation.ts loads this outside the React server layer.
// Nothing secret lives here; it only formats and sends reports.
import { pathOnly, redact } from "@/lib/security/redact";

/**
 * Error monitoring (M10), with no third-party SDK.
 *
 * Every unexpected server error becomes ONE JSON log line (`"devos":"error"`),
 * which the host's log viewer (e.g. Vercel → Logs) can filter and alert on.
 * If DEVOS_ERROR_WEBHOOK_URL is set (https only), the same report is also
 * POSTed there, e.g. to a Slack or Discord incoming webhook.
 *
 * Reports never contain request headers, cookies, query strings, stack traces
 * or raw secrets: messages go through `redact()` first.
 */

export interface ErrorContext {
  /** Where it happened, e.g. "action:saveGoal", "route:/api/mentor", "render". */
  source: string;
  path?: string;
  method?: string;
  /** Next's error digest, the id users see on the error page. */
  digest?: string;
}

export interface ErrorReport {
  devos: "error";
  time: string;
  source: string;
  name: string;
  message: string;
  digest?: string;
  path?: string;
  method?: string;
  /** Short summary for chat webhooks (Slack reads `text`, Discord reads `content`). */
  text: string;
  content: string;
}

export function buildErrorReport(error: unknown, context: ErrorContext, now = new Date()): ErrorReport {
  const fields = typeof error === "object" && error !== null ? (error as { name?: unknown; message?: unknown }) : {};
  const name = typeof fields.name === "string" ? fields.name : typeof error;
  const message = redact(typeof fields.message === "string" ? fields.message : String(error));
  const digest = context.digest ?? (typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined);
  const path = context.path ? pathOnly(context.path) : undefined;
  const summary = `DevOS error in ${context.source}${path ? ` (${context.method ?? "GET"} ${path})` : ""}: ${name}: ${message}${digest ? ` [${digest}]` : ""}`;
  return { devos: "error", time: now.toISOString(), source: context.source, name, message, digest, path, method: context.method, text: summary, content: summary.slice(0, 1_900) };
}

function webhookUrl(): string | null {
  const url = process.env.DEVOS_ERROR_WEBHOOK_URL?.trim();
  return url && URL.canParse(url) && new URL(url).protocol === "https:" ? url : null;
}

/** Log (and optionally forward) an unexpected error. Never throws. */
export async function reportError(error: unknown, context: ErrorContext): Promise<void> {
  let report: ErrorReport;
  try {
    report = buildErrorReport(error, context);
    console.error(JSON.stringify(report));
  } catch {
    console.error(JSON.stringify({ devos: "error", source: context.source, message: "unreportable error" }));
    return;
  }
  const url = webhookUrl();
  if (!url) return;
  try {
    await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(report), signal: AbortSignal.timeout(3_000), cache: "no-store" });
  } catch {
    console.error(JSON.stringify({ devos: "error", source: "monitoring", message: "error webhook unreachable" }));
  }
}
