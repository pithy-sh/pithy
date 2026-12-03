// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type DeclaredRoute, declareRoutes } from "@pithy-sh/core/src/http/lazyRoutes";

/** The schedule routes, mounted beside the saved-query routes when the lakehouse declares `schedules: true`. */
const SCHEDULE_ROUTES: readonly (readonly [string, string])[] = [
  ["POST", "/schedules"],
  ["GET", "/schedules"],
  ["GET", "/schedules/:id"],
  ["POST", "/schedules/:id/pause"],
  ["POST", "/schedules/:id/resume"],
  ["DELETE", "/schedules/:id"],
  ["GET", "/schedules/:id/stats"],
];

/** Every route `registerSavedQueryRoutes` mounts under `base`, the schedule routes among them when scheduling. */
export function savedQueryRouteTable(base: string, options: { readonly schedules?: boolean } = {}): DeclaredRoute[] {
  return declareRoutes(base, [
    ["POST", "/queries"],
    ["GET", "/queries"],
    ["GET", "/queries/:name"],
    ["PUT", "/queries/:name"],
    ["DELETE", "/queries/:name"],
    ["POST", "/queries/:name/run"],
    ["GET", "/queries/:name/stats"],
    ["POST", "/adhoc/estimate"],
    ["POST", "/adhoc/run"],
    ...(options.schedules === true ? SCHEDULE_ROUTES : []),
  ] as Parameters<typeof declareRoutes>[1]);
}
