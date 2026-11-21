import { HardDrive } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Marks pages whose data lives in this browser's localStorage (temporary until Milestone 3). */
export function LocalDataBadge() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className="cursor-default gap-1.5 border-chart-2/30 bg-chart-2/10 text-chart-2">
          <HardDrive className="size-3" aria-hidden />
          Saved in this browser
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        Changes are stored in this browser&apos;s localStorage. They won&apos;t sync to other devices, and clearing site data removes them. Database
        storage arrives in Milestone 3.
      </TooltipContent>
    </Tooltip>
  );
}
