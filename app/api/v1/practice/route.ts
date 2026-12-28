import { readDaily, writeDaily } from "@/lib/server/daily-api";
import { practiceChange } from "@/shared/practice";
import { changePractice } from "@/features/dsa/practice-service";
import { practiceView } from "@/features/dsa/data/practice";

export function GET(request: Request) {
  return readDaily(request, practiceView);
}
export function POST(request: Request) {
  return writeDaily(request, practiceChange, changePractice);
}
