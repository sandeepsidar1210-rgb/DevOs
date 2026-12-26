import "server-only";
import { Prisma } from "@/lib/generated/prisma/client";
import { reportError } from "./monitoring";

export type { ActionResult } from "@/lib/action-result";

/*
 * Server-side helpers for building ActionResults. Unexpected failures are
 * logged on the server and reported generically, so database details never
 * reach the browser.
 */

export const invalidInput = { ok: false, message: "The request was invalid. Please reload and try again." } as const;
export const notFound = { ok: false, message: "That item no longer exists. It may have been deleted." } as const;

/**
 * Inside interactive transactions, Prisma 7's driver adapter can surface raw
 * database errors as `DriverAdapterError` (name) with `cause.kind`, instead of
 * a PrismaClientKnownRequestError code. Both forms are recognised below.
 */
function driverAdapterErrorKind(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || (error as { name?: unknown }).name !== "DriverAdapterError") return undefined;
  const kind = (error as { cause?: { kind?: unknown } }).cause?.kind;
  return typeof kind === "string" ? kind : undefined;
}

export function isUniqueViolation(error: unknown): boolean {
  return (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") || driverAdapterErrorKind(error) === "UniqueConstraintViolation";
}

/** A transaction lost a race with a concurrent change (Postgres 40001 / 40P01 → P2034 or TransactionWriteConflict). */
export function isWriteConflict(error: unknown): boolean {
  return (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") || driverAdapterErrorKind(error) === "TransactionWriteConflict";
}

export const writeConflict = { ok: false, message: "Another change was saved at the same moment. Please try again." } as const;

export const saveFailed = { ok: false, message: "Something went wrong while saving. Please try again." } as const;

export function unexpected(error: unknown, context: string): { ok: false; message: string } {
  void reportError(error, { source: `action:${context}` });
  return saveFailed;
}
