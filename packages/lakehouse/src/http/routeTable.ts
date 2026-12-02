// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type DeclaredRoute, declareRoutes } from "@pithy-sh/core/src/http/lazyRoutes";

/** Every route `registerSavedQueryRoutes` mounts under `base`. */
export function savedQueryRouteTable(base: string): DeclaredRoute[] {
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
  ]);
}
