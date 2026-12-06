// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { BasinError } from "../error";
import { CLOUDFLARE_API } from "../pipelines/client";
import { callCloudflare, type Fetch } from "../rest/http";

/** A token as Cloudflare's verify endpoints describe it. */
export const TokenStatus = z
  .looseObject({
    id: z.string().optional().describe("The token's id."),
    status: z.string().describe("`active`, `disabled` or `expired`."),
    expires_on: z.string().optional().describe("When the token stops working, if it ever does."),
  })
  .describe("What a Cloudflare token verify call answers.");
export type TokenStatus = z.infer<typeof TokenStatus>;

/** How {@link verifySinkToken} is called. */
export interface SinkTokenOptions {
  readonly accountId: string;
  /** The token a sink will write the catalog with. */
  readonly token: string;
  readonly fetch?: Fetch;
}

const PERMANENT =
  "A sink keeps the token it was created with for life, so it must be an API token that never expires. An OAuth login, such as Wrangler's, is not one.";

/**
 * Refuse a token a sink must not be created with.
 *
 * Asks the account endpoint, then the user endpoint, whether the token is active. A token neither reports active, and
 * an active one that carries an expiry date, is refused with a `refused` {@link BasinError}. Only a 401, 403 or 404,
 * or a 400 from the account endpoint, which a user token can draw, counts as an answer about the token. Any other
 * failure, such as a 429, a 5xx or no answer, is thrown as it is.
 */
export async function verifySinkToken(options: SinkTokenOptions): Promise<void> {
  const rest = { token: options.token, ...(options.fetch === undefined ? {} : { fetch: options.fetch }) };
  const urls = [
    `${CLOUDFLARE_API}/accounts/${options.accountId}/tokens/verify`,
    `${CLOUDFLARE_API}/user/tokens/verify`,
  ];
  for (const [index, url] of urls.entries()) {
    let verified: TokenStatus;
    try {
      verified = await callCloudflare(rest, { method: "GET", url }, TokenStatus, "Token verify");
    } catch (error) {
      if (saysNotActive(error, index === 0)) continue;
      throw error;
    }
    if (verified.status !== "active") continue;
    if (verified.expires_on !== undefined)
      throw new BasinError("refused", `The sink token expires on ${verified.expires_on}. ${PERMANENT}`);
    return;
  }
  throw new BasinError("refused", `The sink token is not an active API token. ${PERMANENT}`);
}

/** Whether a verify call's failure says the token is not active there, rather than that the call itself failed. */
function saysNotActive(error: unknown, accountEndpoint: boolean): boolean {
  if (!(error instanceof BasinError)) return false;
  if (error.kind === "auth" || error.kind === "not_found") return true;
  return accountEndpoint && error.kind === "rejected" && error.status === 400;
}
