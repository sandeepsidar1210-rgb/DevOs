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

export function unexpected(error: unknown, context: string): { ok: false; message: string } {
  console.error(`[action:${context}]`, error);
  return { ok: false, message: "Something went wrong while saving. Please try again." };
}
