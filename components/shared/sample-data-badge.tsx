import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface SampleDataBadgeProps {
  label?: string;
  description?: string;
}

/**
 * Visible marker that what's on screen isn't the user's own data:
 * - "Sample data": hard-coded placeholders (not in the database at all).
 * - "Demo data": seeded demo rows the user can't edit yet (Internships, until Milestone 6).
 */
export function SampleDataBadge({
  label = "Sample data",
  description = "These numbers are hard-coded placeholders, not stored anywhere. Real reports arrive in Milestone 8.",
}: SampleDataBadgeProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className="cursor-default gap-1.5 border-warning/30 bg-warning/10 text-warning">
          <FlaskConical className="size-3" aria-hidden />
          {label}
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{description}</TooltipContent>
    </Tooltip>
  );
}
