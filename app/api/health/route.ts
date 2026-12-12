import { connection } from "next/server";
import { getDb } from "@/lib/server/db";
import { reportError } from "@/lib/server/monitoring";

/**
 * Uptime check for the host or a monitor (M10): GET /api/health.
 * Public and read-only. Answers 200 when the app and database respond, 503
 * otherwise. It shows no versions, settings or error details.
 */
export async function GET() {
  await connection();
  try {
    await getDb().$queryRaw`SELECT 1`;
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    await reportError(error, { source: "route:/api/health", method: "GET", path: "/api/health" });
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
