// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { parentPort, workerData } from "node:worker_threads";
import { messageOf } from "@pithy-sh/core/src/error/pithyError";
import { syncLocalLakehouses } from "./localSync";

/**
 * A `pithy dev` session's resync, in a worker thread: its module graph is its own, so it imports every config and
 * every definition module anew, as the session itself cannot once it has imported them. It posts the reports back,
 * or the failure's message.
 */
const { projectDir } = workerData as { projectDir: string };
syncLocalLakehouses(projectDir).then(
  (reports) => parentPort?.postMessage({ reports }),
  (error: unknown) => parentPort?.postMessage({ error: messageOf(error) }),
);
