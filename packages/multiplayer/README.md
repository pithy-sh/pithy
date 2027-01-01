# @pithy-sh/multiplayer

Authoritative, turn-based multiplayer sessions on Cloudflare. The server holds the game state no client can be trusted with, resolves it, and writes a durable result to your own D1.

Sessions infrastructure plus pluggable game models. The session is the same for every game; what a *game* is lives behind a `GameModel`. Three example games ship, and you can register your own. Four pattern helpers give a new one its shape: `simultaneous`, `turnBased`, `timedRounds` and `wageringTable`.

```sh
pithy add multiplayer
```

**Documentation: [pithy.sh/docs/capabilities/multiplayer](https://pithy.sh/docs/capabilities/multiplayer).** Overview, adding it, using it, and the reference: sessions, the game-model seam, hidden state, randomness.

_Everything else is on the site. `pithy.sh/docs` is canonical — new prose goes there, not here._

## Clients

A web app the Worker serves calls the routes through `@pithy-sh/multiplayer/src/client/api`, on its own origin and nowhere else. A mobile app or a game engine generates its client from the Worker's `openapi.json`, and plays the live session socket against its `asyncapi.json`. `pithy contract` writes both.

The session socket's frames are Zod schemas in `src/session/frames.ts`, and the Worker parses every frame it receives with them. Offer `pithy.multiplayer.v1` at the upgrade. How a frame may change between releases is [`docs/SOCKETS.md`](../../docs/SOCKETS.md).

A game model may declare an `action` schema and a `view` schema, and the three built-in games do. A declared `action` is checked before `apply` runs. Both are published in `asyncapi.json` as `<gameKey>.action` and `<gameKey>.view`, so a client in any engine types the part that is the game.

## Games on the clock

A game model runs when a player acts. It can also run on the server's clock. Declare two methods together on the `GameModel`:

- **`nextWakeAt(ctx, state)`** returns when to wake the game next, in ms since the epoch, or `null` for never. It is pure. The session asks it again after every change to the state.
- **`onWake(ctx, state)`** advances the state, as `apply` does, with no player behind it. It can draw randomness and declare ledger effects, and every connected player gets a new state frame.

It works in match and table modes. The session arms one Durable Object alarm, at the earlier of the next wake and the match deadline, and holds no timer, so it can still hibernate between wakes. This is a schedule, not a tick loop: [each wake is a billed request](docs/costs.md#scheduled-wakes).

An alarm can arrive late. Judge the time by `ctx.now`, and handle one due moment per wake. Overdue wakes run in order, and all of them run before an action, a join or a leave is applied. If a wake and the deadline are both due, the wake runs first. After a wake, `nextWakeAt` must be `null` or later than the time just handled.

**A wake that fails saves no state.** It is logged and retried five times, after 1 second, 5 seconds, 15 seconds, 1 minute and 5 minutes. Until it succeeds, the session refuses actions, joins, leaves and a player's close. An operator's close makes one more attempt at the wake, then goes through, unless that attempt completes the match. After the fifth retry fails, the session is abandoned. A retry sees the same state, the same random draws and the same `ctx.now`, so build ledger refs from `ctx.sessionId` and the state, and each effect settles once. Declare a `capture` before the `credit` it pays for, so a wake given up on half way never pays out a stake it did not collect. Any hold the failed wake placed is released.

### Timed rounds

`timedRounds` builds a match of timed rounds on those two methods. It owns the round clock, the break and the round count. Your game supplies its action, its scoring and its view.

```ts
import { registerGameModel } from "@pithy-sh/multiplayer/src/game/model";
import { timedRounds } from "@pithy-sh/multiplayer/src/game/patterns/timedRounds";
import { z } from "zod";

const Rules = z.object({ rounds: z.number().int().describe("How many rounds.") }).describe("Sprint rules.");
const Game = z.object({ taps: z.record(z.string(), z.number()).describe("Taps by player.") }).describe("Sprint state.");
const Tap = z.object({ tap: z.literal(true).describe("One tap.") }).describe("A tap.");

registerGameModel(
  timedRounds({
    kind: "sprint",
    config: Rules,
    game: Game,
    action: Tap,
    timing: (rules) => ({ rounds: rules.rounds, roundMs: 15_000, breakMs: 3_000 }),
    start: () => ({ taps: {} }),
    act: (_ctx, game, player) => ({ state: { taps: { ...game.taps, [player]: (game.taps[player] ?? 0) + 1 } } }),
    score: (ctx, game) => {
      const [a = "", b = ""] = ctx.players;
      const lead = (game.taps[a] ?? 0) - (game.taps[b] ?? 0);
      return { scores: game.taps, winnerUserId: lead === 0 ? null : lead > 0 ? a : b, draw: lead === 0 };
    },
    view: (_ctx, game) => game,
  }),
);
```

A player acts any number of times in a round, and is refused during a break. Each round is scheduled from the planned end of the last, so late alarms add no drift. `onRoundStart` and `onRoundEnd` deal and score a round. `isRoundOver` ends a round early, such as once everyone has answered, and moves the next one up. `isMatchOver` ends the match early. Without them, the match runs out its clock. The view carries `endsAt` and `serverNow`, so a client counts down without trusting its own clock.

It is for `mode: "match"`. If the game sets `turnTimeoutMs`, make it longer than every round and break together.

## When a match ends unfinished

An active match ends unfinished when its `turnTimeoutMs` deadline passes, when a wake keeps failing, or when an operator closes it. Purging a player's account closes it the same way. **A match that holds stakes needs `onAbandon`.** A ledger hold never expires, so a stake nobody releases stays held.

`onAbandon(ctx, state, reason)` says how to settle it. `reason` is `deadline`, `failed-wake` or `operator`. It answers one of three ways:

| Answer | What happens | Recorded as |
|---|---|---|
| `{ kind: "forfeit", forfeitedBy, outcome, effects }` | The winner takes what the effects pay. Valid only for `deadline`, so a losing player gains nothing by letting the clock run out. | `resolved`, with the winner, and published to the leaderboard if the game sets one |
| `{ kind: "refund", effects }` | Every stake goes back to its owner. The effects are `release` only. | `abandoned`, with no winner |
| `{ kind: "nothing" }` | No ledger changes. | `abandoned`, with no winner |

An operator's close records no result row, whatever the answer. The model decides who forfeited, because the session knows only that time ran out. A dropped connection is not abandonment.

A forfeit for any reason but `deadline` is refused. So is one that names no winner, or a winner who forfeited, and so is a refund that does more than release. The match still ends, nothing is paid, and the session logs an error. A model with no `onAbandon` ends with no ledger change, and if it declares `movesBalances` the session logs that stakes may still be held.

The effects settle before the session turns terminal. If that fails, the session stays active, refuses play, and finishes the same ending on a later alarm. It keeps trying, and no stake is settled twice. If the model itself cannot answer, because it was removed or its state no longer reads, an operator's close still ends the match and logs that stakes may be held. If the ledger keeps refusing the effects, an operator's close replaces the ending, and asks `onAbandon` again with the reason `operator`.

A table settles each seat through `onLeave` instead, however it ends.

## Who reads a session

A session reads only for the people in it. The session itself judges membership, and anyone it does not admit gets a 403. Every route answers it as `multiplayer/not_a_member`, and the socket upgrade as a plain 403.

- **`GET /multiplayer/sessions/:id`, the socket, an action and a close:** current members only.
- **`GET /multiplayer/sessions/:id/result`:** anyone who ever joined, a player who left the table included. The session keeps that record.
- **`POST /multiplayer/sessions/:id/leave`:** anyone who ever joined. Leaving closes the player's sockets. A repeated leave is not an error, and its view shows nothing live.

No state frame reaches a socket whose player is no longer a member.

This gates reading, not joining. Whoever holds an open session's id may still join it, by design.

Closing a table, by a player or a management client, settles every seat out first, as each player leaving would. A bet still open on the table is released, never held.

## Management

A management client reaches multiplayer through the control plane, with two scopes. `multiplayer:sessions:read` lists the sessions in flight, reads one session from its Durable Object, and pages the results. `multiplayer:sessions:moderate` closes a session in flight and voids a result. `pithy dashboard connect` grants the read by default and the acts only when asked. Every route is under `/multiplayer/admin/`, and [`docs/CONTROL-PLANE.md`](../../docs/CONTROL-PLANE.md#13-capabilities-contribute-their-own-admin-routes) has each one.

**The session index.** A session is a Durable Object addressed by its id, so nothing could list the live ones. Each session now writes a row to `pithy_multiplayer_sessions` when it opens, rewrites it as its roster and phase move, and deletes it when it ends — resolved, abandoned by its deadline or by a wake that kept failing, or closed. A session in flight before the index existed joins it at its next join, leave or phase change.

**A session read never carries the game's state.** It names the players, who is connected, the deadline and how the session ended. The model's state holds what a player must not see.

**Close** ends a session in flight with no result. An active match settles through its model's [`onAbandon`](#when-a-match-ends-unfinished) first. Every member gets a last state frame whose `outcome.closedReason` is the reason the operator gave, then their sockets close. Write the reason for the players.

**Void** marks a result void, then calls each composed consumer with its id. `@pithy-sh/leaderboard` removes the entries the result put on a board. `@pithy-sh/rating` recalculates every player whose outcomes carried the result's id. The response lists each consumer's outcome with its own report. A consumer that failed, is too old to void, or is no longer composed is named `failed`, never folded into success, and the void stands. A player's own `GET …/result` says when it was voided.

Each act takes an idempotency key and a required reason, and emits one audit event, `multiplayer/session_closed` or `multiplayer/result_voided`. A replayed key changes nothing and emits nothing, and so does voiding a result already void with every consumer done. A close that fails part way is finished by the session's alarm, and the first retry with its key is answered and audited as that close. A new key on a void with a consumer still `failed` or `pending` runs those consumers again, and marks them `pending` while it does. So while a void or a retry may still be running, with a consumer `pending` and the key holding the void spent less than 15 minutes ago (`VOID_LEASE_MS`), a new key is `core/conflict` (409), changes nothing and spends nothing, and no consumer runs twice at once. Every key a void or a retry was sent with stays spent, in `pithy_multiplayer_void_keys`, so a key sent again is a replay however many retries came after it, and a key spent on one result never voids another.

## A person's data

**Anonymized.** When an account is purged, multiplayer replaces the person's id in every session result they played in — the players, the scores and the winner — with `erased-` and a random UUID, so the other players' results stay. A session still in flight that they play in is closed with no result, the other players told why, and its row leaves the index. An export hands the results and the sessions in flight back first. See [`@pithy-sh/auth`'s account lifecycle](../auth/docs/account-lifecycle.md#what-each-capability-does-with-a-persons-rows).

## License

MIT — adopter-side app value, the same as `@pithy-sh/auth` and `@pithy-sh/leaderboard`. The root `LICENSE` covers it.
