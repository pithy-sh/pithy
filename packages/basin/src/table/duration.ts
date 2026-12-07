// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

const UNITS = { d: 86_400_000, h: 3_600_000, m: 60_000, s: 1_000 } as const;

const DURATION = /^(\d+)([dhms])$/;

/** A whole, positive number and `d`, `h`, `m` or `s` (such as `"2h"`) as ms, or `undefined` for anything else. */
export function parseDuration(text: string): number | undefined {
  const match = DURATION.exec(text);
  if (match === null) return undefined;
  const ms = Number(match[1]) * UNITS[match[2] as keyof typeof UNITS];
  return ms > 0 ? ms : undefined;
}

/** A duration in ms as its two largest whole units, such as `3h 12m`. Under a second is `0s`. */
export function formatDuration(ms: number): string {
  const parts: string[] = [];
  let left = Math.max(0, Math.floor(ms));
  for (const [unit, size] of Object.entries(UNITS)) {
    const count = Math.floor(left / size);
    left -= count * size;
    if (count > 0 || parts.length > 0) parts.push(`${count}${unit}`);
    if (parts.length === 2) break;
  }
  const named = parts.filter((part, index) => index === 0 || !part.startsWith("0"));
  return named.length === 0 ? "0s" : named.join(" ");
}
