// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PersonRequiredError } from "@pithy-sh/core/src/error/pithyError";

/** What the delete gate is told. */
export interface ConfirmDeleteOptions {
  /** What the run would delete, as one phrase: `every row of tenant acme from analytics.pageViews in staging`. */
  readonly what: string;
  /** `--confirm-delete`. */
  readonly confirmDelete: boolean;
  /** `--json`: no prompt is shown, so only the flag confirms. */
  readonly json: boolean;
  /** Ask a person, when this run may. Answers whether they said yes. */
  readonly prompt?: () => Promise<boolean>;
}

/**
 * The gate every real `pithy lakehouse delete` passes: `--confirm-delete`, or a person's yes. Without either it
 * refuses `core/person_required`, exit 5, before anything is read or deleted, as `teardown --confirm-reset` does,
 * so an agent stops and asks rather than retrying. Under `--json` nobody is asked and the flag is required.
 */
export async function assertDeleteConfirmed(options: ConfirmDeleteOptions): Promise<void> {
  if (options.confirmDelete) return;
  if (!options.json && options.prompt !== undefined) {
    if (await options.prompt()) return;
    throw new PersonRequiredError({
      message: "Delete not confirmed. Nothing was deleted.",
      action: "Answer yes, or pass --confirm-delete.",
    });
  }
  throw new PersonRequiredError({
    message: `This deletes ${options.what}, and a delete cannot be undone.`,
    action: "Run it with --dry-run to see what it removes, then pass --confirm-delete.",
  });
}
