import type { z } from "zod";

/**
 * Turn a Zod error into `{ field: "first message" }` for forms and
 * ActionResult.fieldErrors. Nested paths are joined with dots; errors
 * without a path go under "_form".
 */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
