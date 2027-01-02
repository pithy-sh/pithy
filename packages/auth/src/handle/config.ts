// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/** The longest handle any config may allow. */
export const MAX_HANDLE_LENGTH = 32;

/** How public handles behave when they are on: the length range, and how often one may change. */
export const HandleSettings = z
  .object({
    minLength: z
      .number()
      .int()
      .min(1)
      .max(MAX_HANDLE_LENGTH)
      .default(3)
      .describe("The fewest characters a handle may have. Defaults to 3."),
    maxLength: z
      .number()
      .int()
      .min(1)
      .max(MAX_HANDLE_LENGTH)
      .default(20)
      .describe(`The most characters a handle may have, up to ${MAX_HANDLE_LENGTH}. Defaults to 20.`),
    cooldownHours: z
      .number()
      .int()
      .positive()
      .default(24)
      .describe(
        "How long, in hours, a handle must wait between changes, and how long a handle given up is held. The first set is free. Defaults to 24.",
      ),
  })
  .refine((settings) => settings.minLength <= settings.maxLength, {
    message: "`minLength` must not be greater than `maxLength`.",
  })
  .describe("Public handle settings: the length range, and the cooldown between changes.");
export type HandleSettings = z.output<typeof HandleSettings>;

/** `auth({ handles })`: off, on with the defaults, or on with settings. */
export const HandlesConfig = z
  .union([z.boolean().describe("`true` turns handles on with the defaults; `false` leaves them off."), HandleSettings])
  .default(false)
  .describe(
    "A unique public handle per player, checked by the text moderator, shown beside leaderboard entries with `include=handle`, exported and purged with the account. Off by default. Turning it on adds its migrations, three routes for players, four for an operator to act on an abusive handle, and the `PublicIdentity` seam. Once migrated, keep it on: `pithy migrate` refuses a set that no longer names an applied migration.",
  );
export type HandlesConfig = z.output<typeof HandlesConfig>;

/** The settings in force, or null when handles are off. */
export function handleSettings(config: HandlesConfig): HandleSettings | null {
  if (config === false) return null;
  return config === true ? HandleSettings.parse({}) : config;
}
