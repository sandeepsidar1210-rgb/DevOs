/**
 * What every Server Action returns. Errors are values, not thrown
 * exceptions, so the client can show them next to the right field.
 * Safe to import from Client Components (types only, no server code).
 */
export type ActionResult<FieldErrors = Record<string, string>> =
  | { ok: true }
  | { ok: false; fieldErrors?: FieldErrors; message?: string };
