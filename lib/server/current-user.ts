import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { getDb } from "./db";
import { DEMO_USER_EMAIL } from "./demo-user";

export class DemoUserNotAllowedError extends Error {
  constructor() {
    super(
      "DevOS has no authentication yet (Milestone 4), so it refuses to serve data in production mode. " +
        "For local testing of a production build only, set DEVOS_ALLOW_DEMO_USER=true.",
    );
  }
}

/**
 * The id of the user whose data this request may read and write.
 *
 * TEMPORARY (until Better Auth in Milestone 4): everyone is the seeded demo
 * user. Every data function and Server Action still goes through here and
 * filters by the returned id, so switching to real sessions is a change to
 * this one function.
 *
 * - `connection()` marks the caller as request-time: pages are never
 *   prerendered with a user's data, and the build never touches the DB.
 * - `cache()` dedupes the lookup within a single request.
 */
export const getCurrentUserId = cache(async (): Promise<string> => {
  await connection();

  if (process.env.NODE_ENV === "production" && process.env.DEVOS_ALLOW_DEMO_USER !== "true") {
    throw new DemoUserNotAllowedError();
  }

  const user = await getDb().user.findUnique({ where: { email: DEMO_USER_EMAIL }, select: { id: true } });
  if (!user) throw new Error("Demo user not found. Run `npm run db:seed` after migrating.");
  return user.id;
});
