/**
 * Production configuration check (M10). instrumentation.ts runs it when a
 * production server starts and refuses to start on any `error`, so a
 * misconfigured deployment fails loudly instead of running insecurely.
 * Values are never included in the messages.
 */
export interface EnvProblem {
  level: "error" | "warning";
  message: string;
}

type Env = Record<string, string | undefined>;

const isLocalHost = (host: string) => host === "localhost" || host === "127.0.0.1" || host === "[::1]";

export function checkEnvironment(env: Env): EnvProblem[] {
  const problems: EnvProblem[] = [];
  const error = (message: string) => problems.push({ level: "error", message });
  const warn = (message: string) => problems.push({ level: "warning", message });

  if (!env.DATABASE_URL) error("DATABASE_URL is not set.");
  else if (URL.canParse(env.DATABASE_URL) && new URL(env.DATABASE_URL).hostname !== "localhost" && !/sslmode=(require|verify-full|verify-ca)/.test(env.DATABASE_URL)) {
    error("DATABASE_URL must use TLS (add sslmode=require or verify-full).");
  }

  const secret = env.BETTER_AUTH_SECRET ?? "";
  if (secret.length < 32 || secret === "replace-with-a-long-random-secret") error("BETTER_AUTH_SECRET must be your own random value of at least 32 characters.");

  const baseUrl = env.BETTER_AUTH_URL ?? "";
  if (!URL.canParse(baseUrl)) error("BETTER_AUTH_URL must be the site's full URL, e.g. https://devos.example.com.");
  else {
    const url = new URL(baseUrl);
    if (url.protocol !== "https:" && !isLocalHost(url.hostname)) error("BETTER_AUTH_URL must use https outside localhost.");
    if (url.pathname !== "/" || baseUrl.endsWith("/")) warn("BETTER_AUTH_URL should be the bare origin, without a path or trailing slash.");
  }

  if (!env.DEVOS_ALLOWED_EMAILS?.trim()) warn("DEVOS_ALLOWED_EMAILS is empty: nobody can sign up.");
  if (Boolean(env.GITHUB_CLIENT_ID) !== Boolean(env.GITHUB_CLIENT_SECRET)) error("Set both GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, or neither.");
  if (!env.ANTHROPIC_API_KEY?.trim()) warn("ANTHROPIC_API_KEY is not set: the AI Mentor stays off.");

  const webhook = env.DEVOS_ERROR_WEBHOOK_URL?.trim();
  if (webhook && (!URL.canParse(webhook) || new URL(webhook).protocol !== "https:")) error("DEVOS_ERROR_WEBHOOK_URL must be an https URL.");
  if (!webhook) warn("DEVOS_ERROR_WEBHOOK_URL is not set: errors are only in the server logs.");

  if (env.TEST_DATABASE_URL) warn("TEST_DATABASE_URL is set on this server. It is only for local tests.");
  return problems;
}
