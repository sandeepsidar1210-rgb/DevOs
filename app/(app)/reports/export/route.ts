import { getReports } from "@/features/reports/data/get-reports";
import { reportsToCsv } from "@/features/reports/lib/aggregate";
import { getCurrentUserId } from "@/lib/server/current-user";

/** Download the signed-in user's weekly and monthly totals as CSV. */
export async function GET() {
  const userId = await getCurrentUserId(); // redirects to /sign-in without a session
  return new Response(reportsToCsv(await getReports(userId)), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="devos-report.csv"',
      "cache-control": "private, no-store",
    },
  });
}
