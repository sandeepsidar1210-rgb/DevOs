"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getModuleByPathname } from "@/config/modules";
import { AppSidebar } from "./app-sidebar";
import { UserMenu } from "./user-menu";

export function Topbar() {
  const pathname = usePathname();
  const current = getModuleByPathname(pathname);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md md:px-6 lg:px-8">
      {/* Mobile: sidebar lives in a slide-over sheet */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="-ml-1.5 md:hidden" aria-label="Open navigation">
            <Menu />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-64 gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">DevOS modules</SheetDescription>
          <AppSidebar onNavigate={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>

      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden text-subtle-foreground sm:inline">DevOS</span>
        <span className="hidden text-subtle-foreground sm:inline" aria-hidden>
          /
        </span>
        <span className="truncate font-medium">{current?.title ?? "DevOS"}</span>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            {/* Visibly disabled until the command palette ships (Milestone 2). */}
            <Button
              variant="outline"
              size="sm"
              aria-disabled
              className="hidden w-56 cursor-default justify-start gap-2 text-subtle-foreground hover:bg-input/30 hover:text-subtle-foreground sm:flex"
            >
              <Search className="size-3.5" />
              <span className="text-xs">Search…</span>
              <kbd className="ml-auto rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">
                Ctrl K
              </kbd>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Command palette — coming in Milestone 2</TooltipContent>
        </Tooltip>
        <UserMenu />
      </div>
    </header>
  );
}
