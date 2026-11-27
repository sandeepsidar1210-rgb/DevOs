import { Logo } from "@/components/layout/logo";

/**
 * Layout for /sign-in and /sign-up: a centred card, no sidebar.
 * `(auth)` is a route group, so it doesn't appear in the URL.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        {children}
      </div>
    </main>
  );
}
