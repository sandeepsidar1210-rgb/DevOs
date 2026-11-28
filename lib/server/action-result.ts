import "server-only";
import { Prisma } from "@/lib/generated/prisma/client";

export type { ActionResult } from "@/lib/action-result";

/*
 * Server-side helpers for building ActionResults. Unexpected failures are
 * logged on the server and reported generically, so database details never
 * reach the browser.
 */

export const invalidInput = { ok: false, message: "The request was invalid. Please reload and try again." } as const;
export const notFound = { ok: false, message: "That item no longer exists. It may have been deleted." } as const;

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** A serializable transaction lost a race with a concurrent change (Postgres 40001 → Prisma P2034). */
export function isWriteConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
}

export const writeConflict = { ok: false, message: "Another change was saved at the same moment. Please try again." } as const;

export function unexpected(error: unknown, context: string): { ok: false; message: string } {
  console.error(`[action:${context}]`, error);
  return { ok: false, message: "Something went wrong while saving. Please try again." };
}
