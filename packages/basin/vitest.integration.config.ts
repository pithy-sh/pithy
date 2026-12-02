import { defineConfig } from "vitest/config";
import { CONFIG_DIR_SETUP } from "../../vitest.shared";

// The live suites, against a real Basin account. Each one skips unless `BASIN_LIVE_ACCOUNT_ID` and
// `BASIN_LIVE_TOKEN` are set, and deletes everything it creates.
export default defineConfig({
  test: {
    name: "integration",
    environment: "node",
    include: ["src/**/*.integration.test.ts"],
    setupFiles: [CONFIG_DIR_SETUP],
    testTimeout: 600_000,
    hookTimeout: 600_000,
    pool: "forks",
    fileParallelism: false,
    passWithNoTests: true,
  },
});
