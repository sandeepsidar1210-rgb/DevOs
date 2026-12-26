import { readDaily, writeDaily } from "@/lib/server/daily-api";
import { goalsView } from "@/lib/server/daily-read";
import { recordId } from "@/lib/server/daily-write";
import { createGoal, setGoalCompleted, updateGoal } from "@/features/goals/service";
import { writes } from "@/shared/daily";

export function GET(request: Request) {
  return readDaily(request, goalsView, true);
}

export function POST(request: Request) {
  return writeDaily(request, writes.goals, (user, input) => {
    if (input.op === "create") return createGoal(user, input.data, recordId(user, input.requestId));
    if (input.op === "complete") return setGoalCompleted(user, input.id, input.completed);
    return updateGoal(user, input.id, input.data, input.before);
  });
}
