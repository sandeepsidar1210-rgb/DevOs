import "server-only";
import { createHash } from "node:crypto";
import { Refuse } from "./transactions";

export const staleEdit = { ok: false, message: "This item changed. Close the editor and reopen it to review the latest version." } as const;
export const duplicate = { ok: false, message: "Already saved. Close the editor to see your entry." } as const;

// A form keeps one request key across retries. The existing primary key also
// protects simultaneous creates, including a retry after a lost response.
export function recordId(userId: string, requestId: string) {
  return "m_" + createHash("sha256").update(JSON.stringify([userId, requestId])).digest("base64url");
}

export function rejectDuplicate(existing: { id: string } | null) {
  if (existing) throw new Refuse(duplicate);
}
