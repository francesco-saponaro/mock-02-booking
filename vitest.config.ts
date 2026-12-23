import { defineConfig } from "vitest/config";

const exclude = ["**/node_modules/**", "dist/**"];
if (!process.env.DATABASE_URL) exclude.push("**/*.integration.test.ts");

export default defineConfig({
  test: {
    exclude,
    coverage: {
      provider: "v8",
      reporter: ["text", "cobertura"],
      exclude: ["dist/**"],
    },
  },
});
