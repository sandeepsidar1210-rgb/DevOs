import { readDaily } from "@/lib/server/daily-api";
import { todayView } from "@/lib/server/daily-read";

export function GET(request: Request) {
  return readDaily(request, todayView);
}
