// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { expect, test } from "vitest";
import { KIT_SESSION_FIELDS, KIT_USER_FIELDS } from "./kitFields";

test("a locale is the only kit column its holder may write: standing, guest mark, device and family are the server's", () => {
  const writable = Object.entries({ ...KIT_USER_FIELDS, ...KIT_SESSION_FIELDS })
    .filter(([, field]) => field.input !== false)
    .map(([name]) => name);
  expect(writable).toEqual(["locale"]);
});
