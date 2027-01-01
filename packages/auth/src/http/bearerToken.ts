// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/** The raw bearer token presented on the Authorization header, or undefined when none/malformed. */
export function bearerToken(headers: Headers): string | undefined {
  const match = headers.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || undefined;
}
