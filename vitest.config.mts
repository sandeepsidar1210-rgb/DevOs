import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit tests for pure logic (formatters, stats, aggregations).
 * Tests live next to the code they test as `*.test.ts`.
 * Component/browser tests will be added separately when needed.
 */
export default defineConfig({
  resolve: {
    // Mirror the `@/*` path alias from tsconfig.json.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["mobile/**", "node_modules/**", ".next/**"],
    // Integration suites each open their own connections to a remote Neon
    // branch; one worker per CPU core caused intermittent connect timeouts.
    maxWorkers: 3,
  },
});
