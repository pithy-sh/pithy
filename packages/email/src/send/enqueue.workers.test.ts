// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { beforeEach, describe, expect, test } from "vitest";
import { emailDatabase, emailSuppressionDatabase } from "../data/tables";
import { email_0001_init } from "../migrations/0001_init";
import { email_0001_suppressions } from "../migrations/0001_suppressions";
import { renderSubject } from "../templates/engine";
import { emailTranslator, kitEmailLayers } from "../templates/messages";
import { defaultTheme } from "../templates/theme";
import { type EnqueueDeps, type EnqueueInput, enqueueEmail, type SendWorkflowBinding } from "./enqueue";
import { suppress } from "./suppression";

/**
 * A caller can read what it just sent: `EnqueueResult.subject` is the subject on the row.
 *
 * Every assertion compares the returned subject with the stored one, read back out of D1, and not with a literal: a
 * literal would still pass if the result stopped following the row. The literals in the last test of the language
 * group prove the comparison can fail.
 *
 * The field is the enqueue-time render and claims nothing about the delivered one. `runSend` renders again when the
 * message leaves and rewrites the column; `runSend.workers.test.ts` covers that boundary.
 *
 * Every return path is covered, because a caller auditing a `suppressed` or `undispatched` send needs the sentence
 * as much as any other. The body is never returned, and nothing here asks for it.
 */

/** The three facts the kit's `invite` template takes. Transactional, so a hard bounce withholds it. */
const INVITE_PAYLOAD = { inviterName: "Sam", organizationName: "Acme", acceptUrl: "https://acme.test/accept" };

/** A send-Workflow binding that records rather than dispatches — enough to make a job `pending`. */
function recordingSender(): SendWorkflowBinding {
  return {
    async create() {
      return undefined;
    },
  };
}

let minted = 0;

/**
 * Enqueue deps over the live Miniflare databases, with a fresh job id per call.
 *
 * `layersFor` is left absent, so the kit's own catalogs answer — which is what a project that composed
 * no i18n capability walks, and what makes the Spanish assertion below a statement about this package
 * rather than about a composition.
 */
function deps(overrides: Partial<EnqueueDeps> = {}): EnqueueDeps {
  minted += 1;
  const id = `job-${minted}`;
  return {
    db: emailDatabase(env.DB),
    fromAddress: "noreply@acme.test",
    fromName: "Acme",
    theme: defaultTheme,
    now: new Date("2026-06-18T12:00:00.000Z"),
    newId: () => id,
    ...overrides,
  };
}

/** An invitation to one address, in one language. */
function invite(to: string, locale?: string): EnqueueInput {
  return { to, template: "invite", payload: INVITE_PAYLOAD, ...(locale === undefined ? {} : { locale }) };
}

/** The subject the row carries, read straight out of D1 — the authority the result has to match. */
async function storedSubject(jobId: string): Promise<string | undefined> {
  const row = await env.DB.prepare("select subject from pithy_email_jobs where id = ?")
    .bind(jobId)
    .first<{ subject: string }>();
  return row?.subject;
}

/** Provision both databases: the app DB the jobs live in, and the shared suppression list. */
async function migrate(): Promise<void> {
  for (const table of ["pithy_email_jobs", "pithy_email_events"]) {
    await env.DB.prepare(`drop table if exists ${table}`).run();
  }
  await env.EMAIL_SUPPRESSIONS.prepare("drop table if exists pithy_email_suppressions").run();
  await email_0001_init.up(emailDatabase(env.DB));
  await email_0001_suppressions.up(emailSuppressionDatabase(env.EMAIL_SUPPRESSIONS));
}

beforeEach(migrate);

describe("an enqueue answers with the subject it wrote", () => {
  test("a queued send: the result carries the row's own sentence", async () => {
    const result = await enqueueEmail(deps({ sender: recordingSender() }), invite("fresh@example.test"));

    expect(result.status).toBe("pending");
    expect(result.subject).toBe(await storedSubject(result.jobId));
  });

  test("a suppressed send: nothing left, and the caller can still audit what did not", async () => {
    await suppress(
      emailSuppressionDatabase(env.EMAIL_SUPPRESSIONS),
      { email: "bounced@example.test", reason: "hard_bounce" },
      new Date(),
    );
    const result = await enqueueEmail(
      deps({ sender: recordingSender(), suppressionDb: emailSuppressionDatabase(env.EMAIL_SUPPRESSIONS) }),
      invite("bounced@example.test"),
    );

    expect(result.status).toBe("suppressed");
    expect(result.suppressionReason).toBe("hard_bounce");
    expect(result.subject).toBe(await storedSubject(result.jobId));
  });

  test("a send with nothing to dispatch it on: a real row, and a real subject", async () => {
    const result = await enqueueEmail(deps(), invite("fresh@example.test"));

    expect(result.status).toBe("undispatched");
    expect(result.subject).toBe(await storedSubject(result.jobId));
  });

  test("a scheduled send, which no Workflow is started for either", async () => {
    const result = await enqueueEmail(deps({ sender: recordingSender() }), {
      ...invite("fresh@example.test"),
      mode: "scheduled",
      sendAt: new Date("2026-06-19T09:00:00.000Z"),
    });

    expect(result.status).toBe("scheduled");
    expect(result.subject).toBe(await storedSubject(result.jobId));
  });
});

describe("and it is the recipient's language, never the kit's English by default", () => {
  test("an invitation enqueued at `es` comes back in Spanish, matching its row", async () => {
    const result = await enqueueEmail(deps({ sender: recordingSender() }), invite("fresh@example.test", "es"));

    expect(result.subject).toBe(await storedSubject(result.jobId));
    // Rendered through the same key, the same registry and the same catalogs the enqueue walked.
    expect(result.subject).toBe(
      renderSubject("invite", INVITE_PAYLOAD, defaultTheme, emailTranslator("es", kitEmailLayers)),
    );
  });

  /** Were the two strings equal, every comparison above would hold whichever language the row was written in. */
  test("the two languages differ, so matching the row is a real claim", async () => {
    const english = await enqueueEmail(deps({ sender: recordingSender() }), invite("fresh@example.test"));
    const spanish = await enqueueEmail(deps({ sender: recordingSender() }), invite("fresh@example.test", "es"));

    expect(english.subject).toBe("Sam invited you to Acme");
    expect(spanish.subject).toBe("Sam te ha invitado a Acme");
  });
});

describe("a placeholder address is never queued", () => {
  const PLACEHOLDER = "Guest1@anonymous.placeholder.invalid";

  /** A binding that counts what it was asked to start. */
  function countingSender(): { sender: SendWorkflowBinding; started: unknown[] } {
    const started: unknown[] = [];
    return {
      started,
      sender: {
        async create(options) {
          started.push(options);
          return undefined;
        },
      },
    };
  }

  async function stored(jobId: string) {
    const row = await env.DB.prepare("select status, error, batch_id from pithy_email_jobs where id = ?")
      .bind(jobId)
      .first();
    const { results: events } = await env.DB.prepare(
      "select type, recipient, detail from pithy_email_events where job_id = ?",
    )
      .bind(jobId)
      .all();
    return { row, events };
  }

  const WITHHELD = {
    row: { status: "suppressed", error: "recipient has no mailbox", batch_id: null },
    events: [{ type: "suppressed", recipient: PLACEHOLDER.toLowerCase(), detail: "no_mailbox" }],
  };

  test("with no suppression database, the row is born suppressed and no Workflow starts", async () => {
    const { sender, started } = countingSender();
    const result = await enqueueEmail(deps({ sender }), invite(PLACEHOLDER));

    expect(result).toEqual({ jobId: result.jobId, status: "suppressed", subject: await storedSubject(result.jobId) });
    expect(started).toEqual([]);
    expect(await stored(result.jobId)).toEqual(WITHHELD);
  });

  test("with a suppression database, it is withheld the same way and names no suppression reason", async () => {
    const { sender, started } = countingSender();
    const suppressionDb = emailSuppressionDatabase(env.EMAIL_SUPPRESSIONS);
    const result = await enqueueEmail(deps({ sender, suppressionDb }), invite(PLACEHOLDER));

    expect(result.status).toBe("suppressed");
    expect(result).not.toHaveProperty("suppressionReason");
    expect(started).toEqual([]);
    expect(await stored(result.jobId)).toEqual(WITHHELD);
  });

  test("a scheduled send is withheld too, so the scheduler never claims it", async () => {
    const result = await enqueueEmail(deps(), {
      ...invite(PLACEHOLDER),
      mode: "scheduled",
      sendAt: new Date("2026-06-19T12:00:00.000Z"),
    });

    expect(result.status).toBe("suppressed");
    expect(await stored(result.jobId)).toEqual(WITHHELD);
  });

  test("it charges no meter", async () => {
    const charges: unknown[] = [];
    const meter: EnqueueDeps["meter"] = async (charge) => {
      charges.push(charge);
    };
    await enqueueEmail(deps({ meter }), {
      ...invite(PLACEHOLDER),
      subject: { subjectType: "organization", subjectId: "acme" },
    });

    expect(charges).toEqual([]);
  });
});
