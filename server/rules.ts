import { command } from "./projection";
export { project } from "./projection";
import { randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import {
  actor,
  apply,
  other,
  opening,
  type Seat,
  type State,
  type Move,
} from "../src/game";
import { automaticCheck } from "../src/match";
import { checkDeck, type Deck } from "../src/workshop";
import { teams, cards } from "../src/cards";
import { publicEvents, type PublicEvent, type Row } from "../src/events";

const key = z
  .number()
  .int()
  .positive()
  .refine((n) => !!cards[n]);
const profile = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[^<>&\x00-\x1f]+$/),
  art: key,
});
export const entry = z.object({
  profile,
  deck: z.object({
    team: z.enum(teams),
    nation: z.string().max(45),
    units: z.array(z.tuple([key, z.number().int().min(1).max(4)])).max(60),
    ride: z.array(key).length(4),
    g: z.array(key).max(16),
  }),
});
export type Entry = z.infer<typeof entry>;
export function deck(e: Entry): Deck {
  const d = { ...e.deck, id: "online", name: "Private deck" };
  checkDeck(d);
  return d;
}
export type Table = {
  users: [string, string];
  entries: [Entry, Entry];
  accepted: boolean[];
  deadline: number;
  state?: State;
  revision: number;
  at: number;
  time: [number, number];
  events?: Row[];
};

const circle = z.number().int().min(0).max(5);
const guardOrigin = z.union([circle, z.enum(["hand", "g", "drop"])]);
const record = z.object({
  seq: z.number().int().positive(),
  turn: z.number().int(),
  phase: z.string(),
  seat: z.union([z.literal(0), z.literal(1)]),
  kind: z.enum([
    "skill",
    "cost",
    "move",
    "reveal",
    "power",
    "battle",
    "status",
    "turn",
    "strike",
    "guard",
    "choice",
  ]),
  text: z.string(),
  key: key.optional(),
  slot: z.number().int().optional(),
  target: z.number().int().optional(),
  origin: guardOrigin.optional(),
  healSlot: z.number().int().min(0).max(5).optional(),
  arrival: z.enum(["deck","ride","g","hand"]).optional(),
  transfer:z.object({from:z.enum(["hand","deck","check"]),to:z.enum(["hand","soul","drop"]),count:z.number().int().min(1).max(80)}).optional(),
  combat: z.object({
    from:circle, to:circle, attack:z.number(), defense:z.number(), shield:z.number(),
    lock:z.boolean(), outcome:z.enum(["Perfect guard","Blocked","Hit","Ally retired"]).optional(),
    guards:z.array(z.object({
      key, shield:z.number(), source:guardOrigin, dest:z.enum(["hold","drop","soul","g"])
    })).max(80)
  }).optional(),
});
function append(t: Table, events: PublicEvent[]) {
  if (!events.length) return;
  const rows = (t.events ??= []);
  for (const event of events) {
    const row = record.safeParse({
      ...event,
      seq: (rows.at(-1)?.seq ?? 0) + 1,
    });
    if (row.success) rows.push(row.data);
  }
  if (rows.length > 240) rows.splice(0, rows.length - 240);
}
export function history(t: Table, since?: number) {
  const rows = t.events ?? [];
  const cursor = rows.at(-1)?.seq ?? 0;
  // A newer server can have written events this reader cannot disclose.
  // Keep only the contiguous readable tail and advertise that boundary.
  const tail: Row[] = [];
  for (let i = rows.length - 1; i >= 0 && tail.length < 240; i--) {
    const parsed = record.safeParse(rows[i]);
    if (!parsed.success || parsed.data.seq !== cursor - tail.length) break;
    tail.push(parsed.data);
  }
  const oldest = cursor - tail.length + 1;
  const reset = since === undefined || since < oldest - 1 || since > cursor;
  const events = tail.reverse().slice(reset ? 0 : since - oldest + 1);
  return { events, oldest, cursor, reset };
}
export function begin(t: Table, now: number) {
  const [a, b] = t.entries;
  const s = opening(a.deck.team, randomInt(2 ** 32), [deck(a), deck(b)]);
  s.active = randomInt(2) as Seat;
  s.redrawSeat = 0;
  for (const p of s.players) {
    for (let i = p.deck.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [p.deck[i], p.deck[j]] = [p.deck[j], p.deck[i]];
    }
    for (const c of [...p.deck, ...p.history, ...p.ride, ...p.g])
      c.id = randomBytes(10).toString("hex");
    p.field[1]!.id = p.history[0].id;
  }
  t.state = s;
  t.at = now;
}
export function advance(t: Table, who: Seat, moves: Move[], now: number) {
  let state = t.state!;
  const events: PublicEvent[] = [];
  if (
    state.phase === "over" ||
    actor(state) !== who ||
    !moves.length ||
    moves.length > 24
  )
    throw Error("Turn");
  const auto = automaticCheck(state);
  const guard = state.phase === "guard" && !state.steps.length;
  if (guard && moves.at(-1)?.kind !== "pass")
    throw Error("Confirm guards together");
  if (auto && (moves.length !== 1 || moves[0].kind !== auto.kind))
    throw Error("Checking");
  for (const [i, m] of moves.entries()) {
    if (actor(state) !== who || state.phase === "over") throw Error("Turn");
    if (
      guard &&
      i < moves.length - 1 &&
      !["guard", "sentinel", "intercept", "gGuard", "blitz"].includes(m.kind)
    )
      throw Error("Guard");
    if (!guard && moves.length > 1 && m.kind !== "pick") throw Error("Payment");
    if (
      m.kind === "redraw" &&
      (!Array.isArray(m.ids) ||
        m.ids.length > 5 ||
        m.ids.some((id) => typeof id !== "string"))
    )
      throw Error("Mulligan");
    const play: Move =
      m.kind === "first" && who === 1
        ? {
            kind: "first",
            seat: other(z.union([z.literal(0), z.literal(1)]).parse(m.seat)),
          }
        : command(state, m);
    const next = apply({ ...state, seed: randomInt(2 ** 32) }, play);
    events.push(...publicEvents(state, next, play));
    state = next;
  }
  append(t, events);
  if (!auto) t.time[who] -= Math.max(0, now - t.at);
  t.at = now;
  t.state = state;
  t.revision++;
}
export function finish(t: Table, loser: Seat, reason: string) {
  const s = t.state!;
  append(t, [
    {
      kind: "status",
      text: reason + " · Match won",
      seat: other(loser),
      turn: s.turn,
      phase: s.phase,
    },
  ]);
  s.winner = other(loser);
  s.phase = "over";
  s.reason = reason;
  t.revision++;
}
export function wakeAt(t: Table) {
  if (!t.state || t.state.phase === "over") return null;
  const auto = automaticCheck(t.state);
  return (
    t.at +
    (auto ? (auto.kind === "reveal" ? 500 : 1250) : t.time[actor(t.state)])
  );
}
export function tick(t: Table, now: number) {
  // Reconstruct elapsed checks at their scheduled instants. Reconnecting
  // after a suspended tab cannot restart the next decision clock.
  for (let due = wakeAt(t); due !== null && due <= now; due = wakeAt(t)) {
    const who = actor(t.state!),
      auto = automaticCheck(t.state!);
    if (auto) advance(t, who, [auto], due);
    else {
      t.time[who] = 0;
      finish(t, who, "Time expired");
    }
  }
}
