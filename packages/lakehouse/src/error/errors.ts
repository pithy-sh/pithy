// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { commandName, remedy } from "@pithy-sh/core/src/cli/command";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { MessageParams } from "@pithy-sh/core/src/i18n/catalog";
import type { UnmarkedString } from "@pithy-sh/core/src/privacy/types";

/** The command that syncs a lakehouse, named in prose. */
export const LAKEHOUSE_SYNC = commandName("lakehouse sync");

/** The remedy for an environment sync has not reached, naming the run when the environment is known. */
export function syncAction(environment?: string): string {
  if (environment === undefined) return `Run \`${LAKEHOUSE_SYNC}\` with this environment's --env, then deploy.`;
  return remedy("lakehouse sync", { flags: { "--env": environment } }).say((command) => `Run ${command}, then deploy.`);
}

/** Variable parts each subclass accepts; `code` and `status` are fixed by the subclass. */
export interface LakehouseErrorArgs {
  /** Override the public, safe-to-expose message. */
  message?: UnmarkedString;
  /** A remedy for the operator: the terminal, `--json` and the log. Never sent to a client. */
  action?: UnmarkedString;
  /** Internal context for logs. Never sent to a client. */
  detail?: UnmarkedString;
  /** Values a translating client interpolates into its own wording for the code. Sent with `message`. */
  params?: MessageParams;
}

/** A row its table's Zod object refuses. Nothing of the batch was sent. */
export class LakehouseInvalidRowError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/invalid_row",
        status: 400,
        message: args.message ?? "A row is not valid for its table. Nothing was sent.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A query Basin SQL cannot run, refused before sending or by Basin itself. */
export class LakehouseQueryRefusedError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/query_refused",
        status: 500,
        message: args.message ?? "The lakehouse cannot run this query.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A lakehouse or table this environment has no synced version of, or a table whose Zod object changed after the last sync. */
export class LakehouseNotSyncedError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/not_synced",
        status: 503,
        message: args.message ?? "The lakehouse is not set up in this environment.",
        action: args.action ?? syncAction(),
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A configuration or lockfile that cannot be honored. */
export class LakehouseInvalidConfigError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/invalid_config",
        status: 500,
        message: args.message ?? "The lakehouse configuration is not valid.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}
