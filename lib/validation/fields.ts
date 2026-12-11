import { z } from "zod";

/** Reusable Zod fields for text typed by the user. Safe on client and server. */

export const ID_MAX = 64;
export const LINK_MAX = 500;

export function requiredText(max: number, missing: string) {
  return z.string({ error: missing }).trim().min(1, missing).max(max, `Keep it under ${max} characters.`);
}

/** Trimmed; missing, null or blank → null. */
export function optionalText(max: number) {
  return z
    .string({ error: "This must be text." })
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .nullish()
    .transform((value) => value || null);
}

/** Normalised http(s) link, or null when it isn't one (javascript:, data:, credentials…). */
export function safeLink(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.href.length > LINK_MAX) return null;
    return url.href;
  } catch {
    return null;
  }
}

export const optionalLink = optionalText(LINK_MAX).transform((value, ctx) => {
  if (value === null) return null;
  const link = safeLink(value);
  if (!link) ctx.addIssue({ code: "custom", message: "Enter a full link, starting with https://" });
  return link;
});

/** The id of another record, or null. Ownership is checked by the action. */
export const optionalId = optionalText(ID_MAX);

export function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= ID_MAX;
}
