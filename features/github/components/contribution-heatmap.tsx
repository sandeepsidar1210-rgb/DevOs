import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { heatLevel, heatmapWeeks, type DayCount } from "../lib/github";

const levels = ["bg-muted", "bg-chart-3/30", "bg-chart-3/55", "bg-chart-3/80", "bg-chart-3"];

/** A year of contributions: one column per week, strongest colour on the busiest days. */
export function ContributionHeatmap({ days, today }: { days: DayCount[]; today: string }) {
  const weeks = heatmapWeeks(days, today);
  const cells = weeks.flat().filter((c) => c !== null);
  const max = Math.max(0, ...cells.map((c) => c.count));
  const total = cells.reduce((sum, c) => sum + c.count, 0);

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div role="img" aria-label={`${total} contributions in the past year`} className="grid min-w-[660px] grid-flow-col grid-rows-7 gap-[3px]">
          {weeks.flatMap((week, w) =>
            week.map((cell, d) =>
              cell ? (
                <span
                  key={cell.date}
                  title={`${formatShortDate(cell.date)}: ${cell.count} contribution${cell.count === 1 ? "" : "s"}`}
                  className={cn("aspect-square rounded-[2px]", levels[heatLevel(cell.count, max)])}
                />
              ) : (
                <span key={`${w}-${d}`} />
              ),
            ),
          )}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1 text-[11px] text-subtle-foreground" aria-hidden>
        <span className="mr-1">Less</span>
        {levels.map((level) => (
          <span key={level} className={cn("size-2.5 rounded-[2px]", level)} />
        ))}
        <span className="ml-1">More</span>
      </div>
    </div>
  );
}
