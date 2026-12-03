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

/** No saved query has this name. */
export class LakehouseQueryNotFoundError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/query_not_found",
        status: 404,
        message: args.message ?? "No saved query has that name.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A saved query already holds this name. A name is the query's address, so it is never shared. */
export class LakehouseQueryNameTakenError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/query_name_taken",
        status: 409,
        message: args.message ?? "A saved query already has that name.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A saved query names a power the role catalog does not declare, so no role could ever hold it. */
export class LakehouseUndeclaredPowerError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/undeclared_power",
        status: 400,
        message: args.message ?? "That power is not declared.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A query that names a table, column or parameter the lakehouse does not have, or that the guard refuses. */
export class LakehouseInvalidQueryError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/invalid_query",
        status: 400,
        message: args.message ?? "That query cannot run on this lakehouse.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** Arguments a query's declared parameters refuse, or a value for a parameter the caller binds. */
export class LakehouseInvalidArgumentsError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/invalid_arguments",
        status: 400,
        message: args.message ?? "Those arguments do not fit the query's parameters.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A query whose estimated scan is above its cap. Nothing ran and nothing was billed. */
export class LakehouseOverCapError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/over_cap",
        status: 400,
        message: args.message ?? "That query would scan more than its cap allows. Nothing ran.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** No schedule has this id in the acting organization, or the caller may not see it. */
export class LakehouseScheduleNotFoundError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/schedule_not_found",
        status: 404,
        message: args.message ?? "No schedule has that id.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}

/** A schedule its saved query or the lakehouse cannot honor. Nothing was saved. */
export class LakehouseInvalidScheduleError extends PithyError {
  constructor(args: LakehouseErrorArgs = {}, options?: { cause?: unknown }) {
    super(
      {
        code: "lakehouse/invalid_schedule",
        status: 400,
        message: args.message ?? "That schedule cannot run.",
        action: args.action,
        detail: args.detail,
        params: args.params,
      },
      options,
    );
  }
}
