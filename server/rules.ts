import { randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import {
  actor,
  apply,
  legal,
  other,
  opening,
  type Seat,
  type State,
  type Move,
} from "../src/game";
import { automaticCheck } from "../src/match";
import { checkDeck, type Deck } from "../src/workshop";
import { teams, cards } from "../src/cards";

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
};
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
        : m;
    state = apply({ ...state, seed: randomInt(2 ** 32) }, play);
  }
  if (!auto) t.time[who] -= Math.max(0, now - t.at);
  t.at = now;
  t.state = state;
  t.revision++;
}
export function finish(t: Table, loser: Seat, reason: string) {
  const s = t.state!;
  s.winner = other(loser);
  s.phase = "over";
  s.reason = reason;
  t.revision++;
}
export function tick(t: Table, now: number) {
  const s = t.state!;
  if (s.phase === "over") return;
  const who = actor(s),
    auto = automaticCheck(s);
  if (auto) {
    if (now - t.at >= (auto.kind === "reveal" ? 500 : 1250))
      advance(t, who, [auto], now);
  } else if (now - t.at >= t.time[who]) finish(t, who, "Time expired");
}

// Hidden cards have no real key or stable identifier on the wire.
export function project(s: State, seat: Seat) {
  const mine = actor(s) === seat;
  const moves = mine ? legal(s) : [];
  const v = structuredClone(s);
  const flip = (id: Seat) => (seat === 0 ? id : other(id));
  if (seat) v.players.reverse();
  for (const cue of v.skillCues ?? []) cue.seat = flip(cue.seat);
  v.active = flip(s.active);
  if (s.redrawSeat !== undefined) v.redrawSeat = flip(s.redrawSeat);
  if (s.winner !== undefined) v.winner = flip(s.winner);
  v.seed = 0;
  v.log = [];
  v.battles = [];
  for (const [i, p] of v.players.entries()) {
    const mask = (zone: string) => (_: unknown, j: number) => ({
      key: 0,
      id: "hidden-" + i + "-" + zone + "-" + j,
    });
    p.deck = p.deck.map(mask("deck"));
    p.hiddenBind = p.hiddenBind?.map(mask("bind"));
    if (i === 1) {
      p.hand = p.hand.map(mask("hand"));
      p.ride = p.ride.map(mask("ride"));
      p.damage = p.damage.map((c, j) =>
        c.up ? c : { ...mask("damage")(c, j), up: false },
      );
      p.g = p.g.map((c, j) => (c.up ? c : { ...mask("g")(c, j), up: false }));
      p.usedSkills = [];
      p.hasStandTriggers = false;
    }
  }
  const step = v.steps[0];
  v.steps = [];
  if (step && mine) {
    if (step.kind === "effect") {
      step.seat = 0;
      if (step.mode === "peek" && s.players[seat].deck.length)
        v.players[0].deck[v.players[0].deck.length - 1] =
          s.players[seat].deck.at(-1)!;
      if (step.mode === "library")
        for (const m of moves) {
          if (m.kind === "pick" && s.players[seat].deck[m.value])
            v.players[0].deck[m.value] = s.players[seat].deck[m.value];
        }
    }
    if (step.kind === "priority") step.seat = 0;
    v.steps = [step];
  } else if (step) v.steps = [{ kind: "priority", seat: 1, options: [] }];
  return { state: v, moves };
}
