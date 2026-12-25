import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    globalSetup: ["./src/test/global-setup.ts"],
    // Each test file runs in its own process with its own database and configuration.
    pool: "forks",
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
