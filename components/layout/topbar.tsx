"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { getModuleByPathname } from "@/config/modules";
import { useIsMac } from "@/hooks/use-is-mac";
import { AppSidebar } from "./app-sidebar";
import { CommandPalette } from "./command-palette";
import { UserMenu } from "./user-menu";

export function Topbar() {
  const pathname = usePathname();
  const current = getModuleByPathname(pathname);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const isMac = useIsMac();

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
        <span className="truncate font-medium">{current?.title ?? (pathname.startsWith("/settings") ? "Settings" : "DevOS")}</span>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setPaletteOpen(true)}
          className="hidden w-56 justify-start gap-2 text-subtle-foreground sm:flex"
        >
          <Search className="size-3.5" />
          <span className="text-xs">Search…</span>
          <kbd className="ml-auto rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setPaletteOpen(true)}
          aria-label="Open command palette"
          className="sm:hidden"
        >
          <Search />
        </Button>
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        <UserMenu />
      </div>
    </header>
  );
}
