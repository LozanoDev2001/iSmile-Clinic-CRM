import { defineConfig } from "vitest/config";

// Pure-function tests only (formatters, selectors); UI is covered by Playwright.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { environment: "node", include: ["tests/unit/**/*.test.ts"] },
});
