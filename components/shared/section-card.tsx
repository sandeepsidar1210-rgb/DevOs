import type { ReactNode } from "react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SectionCardProps {
  title: string;
  description?: ReactNode;
  /** Optional element shown top-right (toggle, link, badge…). */
  action?: ReactNode;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}

/**
 * The standard container for every dashboard widget, so spacing and
 * header styling stay consistent across modules.
 */
export function SectionCard({ title, description, action, className, contentClassName, children }: SectionCardProps) {
  return (
    <Card className={cn("gap-4 py-5 shadow-none", className)}>
      <CardHeader className="px-5">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className={cn("px-5", contentClassName)}>{children}</CardContent>
    </Card>
  );
}
