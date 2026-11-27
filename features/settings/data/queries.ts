import "server-only";
import { getDb } from "@/lib/server/db";

export interface LinkedAccount {
  /** Row id in `accounts`; Better Auth's unlink endpoint takes this and only searches the caller's own accounts. */
  id: string;
  providerId: string;
  /** ISO datetime the method was added. */
  linkedAt: string;
}

/**
 * The user's sign-in methods. Selects ONLY the row id, provider and date: password
 * hashes and (encrypted) OAuth tokens never leave the database layer.
 */
export async function getLinkedAccounts(userId: string): Promise<LinkedAccount[]> {
  const rows = await getDb().account.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, providerId: true, createdAt: true },
  });
  return rows.map((r) => ({ id: r.id, providerId: r.providerId, linkedAt: r.createdAt.toISOString() }));
}
