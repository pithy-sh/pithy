// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { HandleSettings } from "./config";

const PREFIX = "player-";
/** The fewest digits after the prefix, as in `player-4821`. */
const MIN_DIGITS = 4;
const DIGITS = "0123456789";
/** No vowel and none of their look-alikes, so a run of these spells no word. */
const WORDLESS = "bcdfghjkmnpqrstvwxyz23456789";
/** Every letter and digit, for a range so short that leaving any out could leave nothing free. */
const EVERY = "abcdefghijklmnopqrstuvwxyz0123456789";

/** `length` characters of `alphabet`, each equally likely, from the platform's cryptographic source. */
function randomFrom(alphabet: string, length: number): string {
  // A byte at or past the last whole multiple of the alphabet would favor its first characters, so it is drawn again.
  const limit = 256 - (256 % alphabet.length);
  let text = "";
  while (text.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length - text.length))) {
      if (byte < limit) text += alphabet[byte % alphabet.length];
    }
  }
  return text;
}

/**
 * A random handle that fits the length range and the character rule: `player-4821` where the range has room for it,
 * and random letters and digits where it does not. Each later `attempt` draws from a larger space while the range
 * allows one. It may be taken: the caller checks.
 */
export function generateHandle(settings: HandleSettings, attempt: number): string {
  const { minLength, maxLength } = settings;
  const room = maxLength - PREFIX.length;
  if (room >= MIN_DIGITS) {
    return PREFIX + randomFrom(DIGITS, Math.min(room, Math.max(MIN_DIGITS, minLength - PREFIX.length) + attempt));
  }
  return randomFrom(maxLength <= 2 ? EVERY : WORDLESS, maxLength);
}
