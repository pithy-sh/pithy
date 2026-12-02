import { defineConfig } from "vitest/config";
import { CONFIG_DIR_SETUP, NO_ACCOUNT, UNIT_BUDGETS } from "../../vitest.shared";

// Two projects. Nothing here reaches Cloudflare: the client tests go through an injected fetch, and the
// emulator's tests run against a local DuckDB.
//   node    — `*.test.ts`, the emulator's included.
//   workers — `*.workers.test.ts` inside workerd, against an emulator its `globalSetup` starts.
export default defineConfig({
  test: {
    ...UNIT_BUDGETS,
    projects: [
      {
        test: {
          ...UNIT_BUDGETS,
          name: "node",
          environment: "node",
          include: ["src/**/*.test.ts"],
          // `*.integration.test.ts` need a live Basin account; run them with `bun run test:integration`.
          exclude: [
            "src/**/*.integration.test.ts",
            "src/**/*.workers.test.ts",
            "src/**/*.fixture.test.ts",
            "node_modules/**",
          ],
          // No ambient account, no real config directory — see `vitest.shared.ts`.
          env: { ...NO_ACCOUNT },
          setupFiles: [CONFIG_DIR_SETUP],
        },
      },
      "./vitest.workers.config.ts",
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/*.workers.test.ts", "src/**/*.integration.test.ts"],
    },
  },
});
