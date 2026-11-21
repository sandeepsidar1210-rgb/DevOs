import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";

/**
 * Root 404. Handles any URL that matches no route. It renders inside the
 * root layout only (no sidebar), because an unknown URL isn't part of the
 * app shell.
 */
export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center px-4">
      <div className="flex flex-col items-center text-center">
        <Logo />
        <p className="mt-10 font-mono text-sm text-primary">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          This route doesn&apos;t exist in DevOS. Check the URL or head back to your dashboard.
        </p>
        <Button asChild className="mt-6" size="sm">
          <Link href="/">Back to dashboard</Link>
        </Button>
      </div>
    </main>
  );
}
