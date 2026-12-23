import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["**/*.ts"],
      exclude: ["**/__tests__/**", "**/*.test.ts", "llm/providers/**", "examples/**", "vitest.config.ts"],
      reporter: ["text", "json-summary"],
      thresholds: {
        lines: 90,
      },
    },
  },
});
