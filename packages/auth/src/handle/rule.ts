// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { HandleSettings } from "./config";
import { HandleCharsetError, HandleLengthError } from "./errors";

/** ASCII letters, digits, `_` and `-`, starting with a letter or a digit. */
export const HANDLE_CHARACTERS = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** Refuse a handle outside the length range, then one with a character outside the rule. */
export function assertHandleRule(handle: string, settings: HandleSettings): void {
  if (handle.length < settings.minLength || handle.length > settings.maxLength) {
    throw new HandleLengthError({
      minLength: settings.minLength,
      maxLength: settings.maxLength,
      detail: `handle of ${handle.length} characters`,
    });
  }
  if (!HANDLE_CHARACTERS.test(handle)) throw new HandleCharsetError();
}

/**
 * Each character a handle folds by, after case folding: `0` as `o`; `1` and `l` as `i`; and `m` and `w` spelled
 * out as the pairs they read as, `rn` and `vv`. Folding toward the pair, never toward the single letter, is what
 * keeps it independent of position: `vv` overlaps itself, so `vvv` read left to right merges into `wv` while `vw`
 * stays `vw`, though all three look the same. Spelled out, all three are `vvv`.
 */
const LOOK_ALIKES: Readonly<Record<string, string>> = { "0": "o", "1": "i", l: "i", m: "rn", w: "vv" };

/**
 * The form a handle is unique by: case folded, then the ASCII look-alikes (`0` as `o`; `1`, `l` and `i` as `i`;
 * `rn` and `m` as one; `vv` and `w` as one). Two handles with one folded form cannot both be held. Never shown.
 */
export function foldHandle(handle: string): string {
  let folded = "";
  for (const character of handle.toLowerCase()) folded += LOOK_ALIKES[character] ?? character;
  return folded;
}
