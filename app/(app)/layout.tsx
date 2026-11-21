import { AppSidebar } from "@/components/layout/app-sidebar";
import { Topbar } from "@/components/layout/topbar";
import { ImportBanner } from "@/features/browser-import/components/import-banner";

/**
 * App shell for every authenticated-style page.
 * `(app)` is a route group: the parentheses keep it out of the URL,
 * so `app/(app)/dsa/page.tsx` is served at `/dsa`.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 border-r bg-sidebar md:block">
        <AppSidebar />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8">
          <ImportBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
