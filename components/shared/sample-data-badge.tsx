import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Visible marker that the numbers on screen are placeholders, not real data. */
export function SampleDataBadge() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className="cursor-default gap-1.5 border-warning/30 bg-warning/10 text-warning">
          <FlaskConical className="size-3" aria-hidden />
          Sample data
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">
        These numbers are placeholders. Real data arrives with the database (Milestone 3) and integrations.
      </TooltipContent>
    </Tooltip>
  );
}
