"use client"; // Error boundaries must be Client Components.

/**
 * Last-resort error page (M10): shown only if the root layout itself fails.
 * It replaces the whole document, so global styles aren't loaded; the few
 * styles here are inline. The server already reported the error (see
 * instrumentation.ts); only the digest is shown, never the message.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#0b0b0f", color: "#e5e5e5", fontFamily: "system-ui, sans-serif" }}>
        <title>Something went wrong · DevOS</title>
        <main style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ color: "#a1a1aa", marginBottom: 16 }}>DevOS couldn&apos;t load. Try again in a moment.</p>
          {digest && <p style={{ color: "#71717a", fontFamily: "monospace", fontSize: 12 }}>Error id: {digest}</p>}
          <button type="button" onClick={() => retry()} style={{ marginTop: 8, padding: "8px 16px", borderRadius: 6, border: "1px solid #3f3f46", background: "transparent", color: "inherit", cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
