import { readDaily, writeDaily } from "@/lib/server/daily-api";
import { dsaView } from "@/lib/server/daily-read";
import { recordId } from "@/lib/server/daily-write";
import { addAttempt, logProblem, setRevisit, updateAttempt } from "@/features/dsa/service";
import { writes } from "@/shared/daily";

export function GET(request: Request) {
  return readDaily(request, dsaView);
}

export function POST(request: Request) {
  return writeDaily(request, writes.dsa, (user, input) => {
    switch (input.op) {
      case "log": return logProblem(user, input.data, recordId(user, input.requestId));
      case "attempt": return addAttempt(user, input.id, input.data, recordId(user, input.requestId));
      case "edit": return updateAttempt(user, input.id, input.data, input.before);
      case "revisit": return setRevisit(user, input.id, input.revisit);
    }
  });
}
