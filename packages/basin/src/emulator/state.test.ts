// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { statePath } from "./state";

const CWD = resolve("/work/shop");

describe("statePath", () => {
  it("sits beside wrangler's own stores by default: <projectRoot>/.wrangler/state/v3/basin", () => {
    expect(statePath({ projectRoot: "/srv/app" }, CWD)).toBe(resolve("/srv/app/.wrangler/state/v3/basin"));
  });

  it("takes the working directory as the project root when none is given", () => {
    expect(statePath({}, CWD)).toBe(join(CWD, ".wrangler", "state", "v3", "basin"));
  });

  it("follows wrangler's --persist-to: <persistTo>/v3/basin", () => {
    expect(statePath({ projectRoot: "/srv/app", persistTo: "/var/state" }, CWD)).toBe(resolve("/var/state/v3/basin"));
  });

  it("reads a relative persistTo from the project root, as wrangler reads it from where it runs", () => {
    expect(statePath({ projectRoot: "/srv/app", persistTo: ".state" }, CWD)).toBe(resolve("/srv/app/.state/v3/basin"));
  });

  it("uses an explicit path as it is, over both", () => {
    expect(statePath({ projectRoot: "/srv/app", persistTo: "/var/state", path: "/tmp/basin" }, CWD)).toBe(
      resolve("/tmp/basin"),
    );
    expect(statePath({ projectRoot: "/srv/app", path: "local-basin" }, CWD)).toBe(resolve("/srv/app/local-basin"));
  });

  it("refuses an empty directory name rather than reading it as the project root", () => {
    for (const location of [{ path: "" }, { persistTo: " " }, { projectRoot: "" }]) {
      expect(() => statePath(location, CWD)).toThrow(BasinError);
    }
  });
});
