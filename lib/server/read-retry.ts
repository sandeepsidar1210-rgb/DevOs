import "server-only";
import { databaseDiagnostics } from "./monitoring";

// A queued pg-pool checkout can time out while opening its new connection.
// Both named pg-pool timers fire before that read receives a client.
// Exclude SQL timeouts, connection resets and generic transaction errors.
function failedToConnect(error: unknown) {
  if (!(error instanceof Error)) return false;
  for (const item of [error, error.cause]) {
    if (item && typeof item === "object" && "syscall" in item &&
        item.syscall !== "connect" && item.syscall !== "getaddrinfo") return false;
  }
  const { code, causeCode, reason } = databaseDiagnostics(error);
  if (reason === "connect-timeout" || reason === "pool-wait-timeout") return true;
  const retryable = ["P1001", "ECONNREFUSED", "EAI_AGAIN", "ETIMEDOUT"];
  if (code) return retryable.includes(code);
  return !!causeCode && retryable.includes(causeCode);
}

// Opt in only at pure read boundaries, after authentication. Never wrap
// session resolution (which may refresh a session), writes or transactions.
export async function retryDatabaseRead<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!failedToConnect(error)) throw error;
    console.warn(JSON.stringify({ devos: "db-read-retry", ...databaseDiagnostics(error) }));
    await new Promise(resolve => setTimeout(resolve, 150 + Math.floor(Math.random() * 100)));
    return read();
  }
}
