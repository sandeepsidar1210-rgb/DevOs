import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge Tailwind class names.
 * `clsx` handles conditionals (`{ "opacity-50": disabled }`) and
 * `twMerge` resolves conflicts so the last class wins (`px-2 px-4` → `px-4`).
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
