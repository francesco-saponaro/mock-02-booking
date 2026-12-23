import { defineConfig } from "vitest/config";

const exclude = ["**/node_modules/**", "dist/**"];
if (!process.env.DATABASE_URL) exclude.push("**/*.integration.test.ts");

export default defineConfig({
  test: {
    // Each test starts its own PGlite database, which can take about 5s when several test files start at once.
    testTimeout: 15_000,
    exclude,
    coverage: {
      provider: "v8",
      reporter: ["text", "cobertura"],
      exclude: ["dist/**"],
    },
  },
});
