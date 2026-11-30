// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * The public-identity seam (`c.var.publicIdentity`): the name a player shows other players, read by any
 * capability without importing the one that stores it.
 *
 * `@pithy-sh/auth` fills it when `auth({ handles: true })` is composed. Otherwise it is {@link noPublicIdentity}:
 * no handles, and every lookup answers nobody. A reader checks {@link PublicIdentity.handles} to tell "this
 * Worker has no handles" from "this player has none", and leaves the field out for the first.
 */
export interface PublicIdentity {
  /** Whether this Worker composes public handles at all. */
  readonly handles: boolean;
  /**
   * Each user's handle, as its owner typed it, for every id that has one, in one lookup. An id with no handle,
   * or no account, is absent from the map. Never answers anything but the handle.
   */
  handlesOf(userIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

/** The seam with nothing composed behind it: no handles, and nobody resolved. */
export const noPublicIdentity: PublicIdentity = {
  handles: false,
  handlesOf: async () => new Map(),
};
