import { resolveSessionUser } from "@/lib/server/current-user";
import { profileSchema } from "@/shared/profile";

export async function GET(request: Request) {
  const profile = await resolveSessionUser(request.headers);
  const headers = { "Cache-Control": "private, no-store" };
  return profile
    ? Response.json(profileSchema.parse(profile), { headers })
    : Response.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401, headers });
}
