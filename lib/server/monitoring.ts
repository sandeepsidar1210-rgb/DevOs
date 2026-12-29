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
 * Database reports use structured fields only. Raw Prisma messages, SQL,
 * driver metadata and stack headers can contain connection or request data.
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
  code?: string;
  modelName?: string;
  clientVersion?: string;
  causeCode?: string;
  reason?: "connect-timeout" | "pool-wait-timeout";
  stack?: string[];
  digest?: string;
  path?: string;
  method?: string;
  /** Short summary for chat webhooks (Slack reads `text`, Discord reads `content`). */
  text: string;
  content: string;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
}

function valid(value: unknown, pattern: RegExp) {
  return typeof value === "string" && pattern.test(value) ? value : undefined;
}

const codePattern = /^(?:P\d{4}|[0-9A-Z]{5}|E[A-Z_]{2,30}|ERR_TLS_CERT_ALTNAME_INVALID)$/;

// Keep file locations only. Never forward the first line, user directories,
// function arguments, URLs, SQL snippets or raw cause objects.
function stackLocations(stack: unknown) {
  if (typeof stack !== "string") return undefined;
  const frames: string[] = [];
  for (const frame of stack.split("\n").slice(1)) {
    if (!/^\s+at /.test(frame) || /[?#=]|:\/\//.test(frame)) continue;
    const match = frame.match(/[/\\]([\w.-]{1,80}\.[cm]?[jt]sx?:\d+:\d+)\)?\s*$/);
    if (match) frames.push(redact(match[1]));
    if (frames.length === 10) break;
  }
  return frames.length ? frames : undefined;
}

// pg-pool has no error code for these two timeouts. Match its fixed
// messages without forwarding arbitrary text or assigning a fake errno.
export function poolTimeout(error: unknown) {
  if (!(error instanceof Error)) return;
  if (error.message === "Connection terminated due to connection timeout") return "connect-timeout" as const;
  if (error.message === "timeout exceeded when trying to connect") return "pool-wait-timeout" as const;
}

export function databaseDiagnostics(error: unknown) {
  const fields = record(error);
  const meta = record(fields.meta);
  const driver = record(meta.driverAdapterError);
  const cause = record(driver.cause);
  const underlying = record(fields.cause);
  return {
    code: valid(fields.code ?? fields.errorCode, codePattern),
    reason: poolTimeout(error),
    modelName: valid(meta.modelName, /^[A-Z][A-Za-z0-9]{0,47}$/),
    clientVersion: valid(fields.clientVersion, /^\d+\.\d+\.\d+$/),
    causeCode: valid(underlying.code, codePattern) ?? valid(record(underlying.cause).code, codePattern)
      ?? valid(cause.originalCode, codePattern)
      ?? valid(cause.code, codePattern) ?? valid(driver.code, codePattern),
    stack: stackLocations(fields.stack),
  };
}

export function buildErrorReport(error: unknown, context: ErrorContext, now = new Date()): ErrorReport {
  const fields = record(error);
  const name = redact(valid(fields.name, /^[\w.]{1,64}$/) ?? typeof error);
  const database = name.startsWith("Prisma") || name === "DriverAdapterError" || name === "DatabaseError"
    || fields.clientVersion !== undefined || poolTimeout(error) !== undefined || context.source.startsWith("db:");
  const details = database ? databaseDiagnostics(error) : undefined;
  const message = details
    ? ["Database operation failed", details.modelName, details.code, details.causeCode, details.reason].filter(Boolean).join(" / ")
    : redact(typeof fields.message === "string" ? fields.message : String(error));
  const digest = valid(context.digest ?? fields.digest, /^\d{1,32}$/);
  const source = redact(pathOnly(context.source));
  const path = context.path ? redact(pathOnly(context.path)) : undefined;
  const method = valid(context.method, /^[A-Z]{3,10}$/);
  const summary = `DevOS error in ${source}${path ? ` (${method ?? "GET"} ${path})` : ""}: ${name}: ${message}${digest ? ` [${digest}]` : ""}`;
  return { devos: "error", time: now.toISOString(), source, name, message, ...details, digest, path, method, text: summary, content: summary.slice(0, 1_900) };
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
    console.error(JSON.stringify({ devos: "error", source: "monitoring", message: "unreportable error" }));
    return;
  }
  const url = webhookUrl();
  if (!url) return;
  try {
    await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...report, stack: undefined }), signal: AbortSignal.timeout(3_000), cache: "no-store" });
  } catch {
    console.error(JSON.stringify({ devos: "error", source: "monitoring", message: "error webhook unreachable" }));
  }
}
