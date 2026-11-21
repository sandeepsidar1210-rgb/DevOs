"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { appModules, moduleGroups } from "@/config/modules";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Ctrl/⌘ + K palette. `cmdk` does the fuzzy filtering and keyboard
 * navigation; we only provide the items and what happens on select.
 * `keywords` let "leetcode" find the DSA tracker, etc.
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();

  // Global shortcut. Registered once; cleaned up on unmount.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  function go(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Command palette"
      description="Jump to any DevOS module"
      className="top-[20%] translate-y-0 sm:max-w-lg"
    >
      <CommandInput placeholder="Where do you want to go?" />
      <CommandList>
        <CommandEmpty>No matching modules.</CommandEmpty>
        {moduleGroups.map((group) => (
          <CommandGroup key={group} heading={group}>
            {appModules
              .filter((m) => m.group === group)
              .map((m) => {
                const Icon = m.icon;
                return (
                  <CommandItem
                    key={m.id}
                    value={m.title}
                    keywords={[m.description, ...m.keywords]}
                    onSelect={() => go(m.href)}
                    className="gap-3"
                  >
                    <Icon className="text-muted-foreground" />
                    <span>{m.title}</span>
                    <CommandShortcut className="hidden sm:inline">{m.description}</CommandShortcut>
                  </CommandItem>
                );
              })}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
