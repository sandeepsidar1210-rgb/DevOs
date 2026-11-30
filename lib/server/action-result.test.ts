import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { isUniqueViolation, isWriteConflict } = await import("./action-result");
const { Prisma } = await import("@/lib/generated/prisma/client");

/** What @prisma/adapter-pg throws inside interactive transactions (name + cause.kind). */
function adapterError(kind: string): Error {
  return Object.assign(new Error(kind), { name: "DriverAdapterError", cause: { kind } });
}
const known = (code: string) => new Prisma.PrismaClientKnownRequestError("x", { code, clientVersion: "test" });

describe("race detection", () => {
  it("recognises serialization failures in both forms", () => {
    expect(isWriteConflict(known("P2034"))).toBe(true);
    expect(isWriteConflict(adapterError("TransactionWriteConflict"))).toBe(true);
    expect(isWriteConflict(adapterError("UniqueConstraintViolation"))).toBe(false);
    expect(isWriteConflict(new Error("TransactionWriteConflict"))).toBe(false);
    expect(isWriteConflict(null)).toBe(false);
  });
  it("recognises unique violations in both forms", () => {
    expect(isUniqueViolation(known("P2002"))).toBe(true);
    expect(isUniqueViolation(adapterError("UniqueConstraintViolation"))).toBe(true);
    expect(isUniqueViolation(known("P2025"))).toBe(false);
  });
});
