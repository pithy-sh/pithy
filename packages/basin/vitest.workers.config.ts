import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { COMPATIBILITY_DATE } from "../../compatibility";
import { UNIT_BUDGETS, WORKERS_ENV_SETUP } from "../../vitest.shared";

// Workers-runtime project: example H. `globalSetup` starts a throwaway local Basin in Node and provides
// its address; `*.workers.test.ts` run inside workerd and reach it over loopback, as a Worker would.
// `hysnappy` is aliased as the README tells a Worker to alias it: workerd compiles no WebAssembly from bytes.
export default defineConfig({
  resolve: {
    alias: { hysnappy: fileURLToPath(new URL("./src/iceberg/snappyWorker.ts", import.meta.url)) },
  },
  plugins: [
    cloudflareTest({
      miniflare: {
        compatibilityDate: COMPATIBILITY_DATE,
        compatibilityFlags: ["nodejs_compat"],
      },
    }),
  ],
  test: {
    ...UNIT_BUDGETS,
    name: "workers",
    include: ["src/**/*.workers.test.ts"],
    globalSetup: ["./src/emulator/vitestSetup.fixture.test.ts"],
    setupFiles: [WORKERS_ENV_SETUP],
  },
});
