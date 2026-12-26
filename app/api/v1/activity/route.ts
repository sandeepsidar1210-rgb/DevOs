import { readDaily, writeDaily } from "@/lib/server/daily-api";
import { activityView } from "@/lib/server/daily-read";
import { recordId } from "@/lib/server/daily-write";
import { logActivity, updateActivity } from "@/features/activity/service";
import { writes } from "@/shared/daily";

export function GET(request: Request) {
  return readDaily(request, activityView, true);
}

export function POST(request: Request) {
  return writeDaily(request, writes.activity, (user, input) => {
    if (input.op === "create") return logActivity(user, input.data, recordId(user, input.requestId));
    return updateActivity(user, input.id, input.data, input.before);
  });
}
