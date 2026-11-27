"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { appModules, getModuleByPathname, moduleGroups } from "@/config/modules";
import { Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { useSessionUser } from "./use-session-user";

interface AppSidebarProps {
  /** Called after a link is clicked — the mobile sheet uses it to close itself. */
  onNavigate?: () => void;
}

/**
 * Sidebar navigation. Client Component because the active link depends on
 * `usePathname()`. All routes here are static, so with Cache Components the
 * pathname is known at prerender time and no Suspense boundary is needed.
 */
export function AppSidebar({ onNavigate }: AppSidebarProps) {
  const pathname = usePathname();
  const activeId = getModuleByPathname(pathname)?.id;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Link href="/" onClick={onNavigate} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>
      </div>

      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {moduleGroups.map((group) => (
          <div key={group}>
            <p className="mb-1.5 px-2 text-[11px] font-medium tracking-wider text-subtle-foreground uppercase">
              {group}
            </p>
            <ul className="space-y-0.5">
              {appModules
                .filter((m) => m.group === group)
                .map((m) => {
                  const isActive = m.id === activeId;
                  const Icon = m.icon;
                  return (
                    <li key={m.id}>
                      <Link
                        href={m.href}
                        onClick={onNavigate}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "group flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isActive
                            ? "bg-accent text-foreground"
                            : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                        )}
                      >
                        <Icon
                          className={cn(
                            "size-4 shrink-0",
                            isActive ? "text-primary" : "text-subtle-foreground group-hover:text-muted-foreground",
                          )}
                          aria-hidden
                        />
                        <span className="truncate">{m.title}</span>
                        {m.badge && (
                          <span className="ml-auto rounded-sm border px-1 font-mono text-[10px] text-subtle-foreground">
                            {m.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t p-3">
        <SidebarUser />
      </div>
    </div>
  );
}

/** Signed-in user at the bottom of the sidebar, with a sign-out button. */
function SidebarUser() {
  const { user, initial, isPending, signOut, signingOut } = useSessionUser();
  return (
    <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
      <div className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-medium text-primary">
        {isPending ? "" : initial}
      </div>
      <div className="min-w-0 flex-1">
        {isPending ? (
          <>
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-1 h-3 w-32" />
          </>
        ) : (
          <>
            <p className="truncate text-sm font-medium">{user?.name}</p>
            <p className="truncate text-xs text-subtle-foreground">{user?.email}</p>
          </>
        )}
      </div>
      <Button variant="ghost" size="icon-xs" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out">
        {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
      </Button>
    </div>
  );
}
