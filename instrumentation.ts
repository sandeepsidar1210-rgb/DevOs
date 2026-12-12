import type { Instrumentation } from "next";

/**
 * Server start-up and error hooks (M10).
 *
 * register(): on a production Node server, check the configuration and refuse
 * to start if it is unsafe (see lib/security/env-check.ts).
 * onRequestError(): every error Next catches on the server (pages, Server
 * Actions, route handlers, proxy) is reported without secrets (lib/server/monitoring.ts).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { checkEnvironment } = await import("./lib/security/env-check");
  const problems = checkEnvironment(process.env);
  for (const p of problems) console[p.level === "error" ? "error" : "warn"](JSON.stringify({ devos: "config", level: p.level, message: p.message }));
  const errors = problems.filter((p) => p.level === "error");
  if (errors.length > 0) throw new Error(`DevOS refused to start: ${errors.map((p) => p.message).join(" ")} See docs/DEPLOYMENT.md.`);
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("./lib/server/monitoring");
  await reportError(error, { source: `${context.routeType}:${context.routePath}`, path: request.path, method: request.method });
};
