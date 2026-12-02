import { defineConfig } from "vitest/config";
import { CONFIG_DIR_SETUP, NO_ACCOUNT, UNIT_BUDGETS } from "../../vitest.shared";

// One project. Every HTTP call goes through an injected fetch, so nothing here reaches Cloudflare.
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
          exclude: ["src/**/*.integration.test.ts", "node_modules/**"],
          // No ambient account, no real config directory — see `vitest.shared.ts`.
          env: { ...NO_ACCOUNT },
          setupFiles: [CONFIG_DIR_SETUP],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
    },
  },
});
