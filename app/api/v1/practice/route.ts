import { readDaily, writeDaily } from "@/lib/server/daily-api";
import { practiceChange } from "@/shared/practice";
import { changePractice } from "@/features/dsa/practice-service";
import { practiceView } from "@/features/dsa/data/practice";

export function GET(request: Request) {
  return readDaily(request, async user => {
    const data = await practiceView(user);
    // Older installed builds have a strict three-level enum and attempt shape.
    if (request.headers.get("x-devos-dsa") !== "15") {
      data.problems = data.problems.filter(p => p.difficulty !== "Unknown");
      for (const p of data.problems) for (const a of p.attempts) delete a.repository;
    }
    return data;
  });
}
export function POST(request: Request) {
  return writeDaily(request, practiceChange, changePractice);
}
