import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: "./src/test/globalSetup.ts",
    // Test files share one database, so they take turns.
    fileParallelism: false,
  },
});
