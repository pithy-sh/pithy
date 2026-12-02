#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { main } from "./main";

process.exitCode = await main(process.argv.slice(2), {
  env: process.env,
  cwd: process.cwd(),
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
});
