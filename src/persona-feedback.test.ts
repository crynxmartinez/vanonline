import "./test-support/mechanics";
import { it, expect } from "vitest";
import { cards } from "./cards";
import { automaticCheck } from "./match";
import {
  duel,
  guard,
  strike,
  pass,
  play,
  scene,
} from "./test-support/battle-scene";
import { apply, applyRecorded, legal, type State } from "./game";
import { project } from "../server/projection";
import { publicEvents } from "./events";
import { presentations } from "./cinema";
import { preparePresentation } from "./presentation";
import { cardMotions } from "./motion";
import {
  personaFeedback,
  lastStandSeats,
  strainedGuard,
  fractureVisible,
} from "./persona-feedback";

const reveal = { kind: "reveal" } as const;
const power = { kind: "power", slot: 1 } as const;
const heal = { kind: "heal", slot: 0 } as const;
const collect = { kind: "collect" } as const;
const check = (key = 53, n = 5, critical = 1, opponent = 0) => {
  const s = duel();
  for (const [id, p] of s.players.entries())
    p.damage = p.deck
      .splice(0, id ? opponent : n)
      .map((c) => ({ ...c, up: true }));
  s.players[1].field[0]!.critical = critical;
  s.players[0].deck.push({ key: 42, id: "next" }, { key, id: "sixth" });
  return play(s, strike(), pass, reveal);
};
const facts = (a: State, b: State) => personaFeedback(a, b, cardMotions(a, b));

it.each(["Critical", "Stand", "Draw"])("collects lethal %s without resolving bonuses", (kind) => {
  const key = Number(Object.keys(cards).find(k => cards[+k].trigger === kind));
  const s = check(key, 5, 2);
  expect(legal(s)).toEqual([collect]);
  expect(automaticCheck(s)).toEqual(collect);
  expect(() => apply(s, power)).toThrow("Illegal move");
  const end = apply(s, collect);
  expect(end.players[0].field).toEqual(s.players[0].field);
  expect(end.players[0].hand).toEqual(s.players[0].hand);
  expect(end.players[0].damage.at(-1)?.id).toBe("sixth");
  expect(end.reason).toBe("Six damage.");
  expect(end.winner).toBe(1);
  expect(legal(check(key, 4, 2))).toContainEqual(power);
  const recorded = applyRecorded(s, power);
  const effect = kind === "Draw" ? { kind: "drawTrigger" } as const
    : kind === "Stand" ? { kind: "stand", slot: 1 } as const
    : { kind: "critical", slot: 1 } as const;
  expect(applyRecorded(recorded, effect).winner).toBe(1);
  expect(applyRecorded(s, collect)).toEqual(end);
});

it("repairs exactly once on a real sixth Heal for both seats and collects once", () => {
  const a = apply(check(), power),
    b = apply(a, heal);
  for (const seat of [0, 1] as const) {
    const x = project(a, seat).state,
      y = project(b, seat).state;
    expect(facts(x, y).repair).toEqual({ seat, count: 5, remaining: 0 });
    expect(facts(y, y).repair).toBeUndefined();
    const routes = cardMotions(x, y).map((m) => m.from.zone + "-" + m.to.zone);
    for (const r of ["check-damage", "damage-drop"])
      expect(routes.filter((v) => v === r)).toHaveLength(1);
  }
  const fake = structuredClone(b);
  fake.players[0].drop = [];
  expect(facts(a, fake).repair).toBeUndefined();
  const changed = structuredClone(b);
  changed.players[0].field[1]!.id = "replacement";
  expect(facts(a, changed).repair).toBeUndefined();
});
it("waits for collection when healing before power", () => {
  const a = check(),
    mid = apply(a, heal),
    b = apply(mid, power);
  expect(facts(a, mid).repair).toBeUndefined();
  expect(facts(mid, b).repair?.count).toBe(5);
});
it("bridges a face-down heal for the opponent without leaking its private id or inventing a Flip", () => {
  const a = apply(check(), power);
  a.players[0].damage[0].up = false;
  const b = apply(a, heal);
  const x = project(a, 1).state,
    y = project(b, 1).state;
  const events = publicEvents(a, b, heal).map((e) => ({
    ...e,
    seat: e.seat === 0 ? (1 as const) : (0 as const),
  }));
  expect(JSON.stringify(events)).not.toContain(a.players[0].damage[0].id);
  const moves = cardMotions(x, y, events);
  expect(
    moves.filter((m) => m.from.zone === "damage" && m.to.zone === "drop"),
  ).toHaveLength(1);
  expect(moves.some((m) => m.kind === "flip")).toBe(false);
  expect(personaFeedback(x, y, moves).repair?.seat).toBe(1);
});
it("fails Heal legally at four vs five and never repairs a synthetic failed sixth", () => {
  const a = apply(check(53, 4, 1, 5), power);
  expect(legal(a).some((m) => m.kind === "heal")).toBe(false);
  expect(facts(a, apply(a, collect)).repair).toBeUndefined();
  // Six opposing damage cannot occur in a live check. Robustness fixture only.
  const synthetic = apply(check(53, 5, 1, 6), power),
    b = apply(synthetic, collect);
  expect(facts(synthetic, b).defeated).toBe(0);
  expect(facts(synthetic, b).repair).toBeUndefined();
});
it("requires the checked card to land at six and only shatters on confirmed defeat", () => {
  const a = check(42),
    b = apply(a, collect);
  expect(facts(a, b).defeated).toBe(0);
  expect(facts(b, b).defeated).toBeUndefined();
  expect(facts(a, { ...a, phase: "over", winner: 1 }).defeated).toBeUndefined();
  expect(facts(a, { ...b, winner: 0 }).defeated).toBeUndefined();
});
it("recounts checks and pulses exactly once after healing during a critical", () => {
  const a = apply(check(53, 5, 2), power),
    b = apply(a, heal),
    c = apply(b, reveal);
  expect(facts(a, b).repair).toEqual({ seat: 0, count: 5, remaining: 1 });
  expect(facts(b, c).pulse).toEqual({ seat: 0, index: 5 });
  expect(facts(c, c).pulse).toBeUndefined();
  expect(facts(c, apply(c, collect)).pulse).toBeUndefined();
  const s = duel();
  s.players[1].field[0]!.critical = 2;
  const guarded = play(s, strike(), guard);
  expect(facts(guarded, apply(guarded, pass)).pulse).toBeUndefined();
  s.players[0].field[0] = structuredClone(s.players[0].field[1]);
  const ally = apply(s, strike(0, 0));
  expect(facts(ally, apply(ally, pass)).pulse).toBeUndefined();
});
it("distinguishes a real threshold crossing from another target, already ahead and a paid sentinel", () => {
  const [a, b] = scene("tie");
  expect(facts(a, b).reversal).toMatchObject({ attack: 23, defense: 23 });
  expect(
    facts(a, apply(a, { kind: "power", slot: 0 })).reversal,
  ).toBeUndefined();
  const pg = play(duel(true), strike(1), {
    kind: "sentinel",
    id: "private-2",
    discard: "private-4",
  });
  const lock = apply(pg, pass),
    c = apply(lock, reveal);
  expect(facts(pg, lock).perfect).toBe(true);
  expect(facts(c, apply(c, power)).reversal).toBeUndefined();
  const high = play(duel(true), strike(1), pass, reveal);
  expect(facts(high, apply(high, power)).reversal).toBeUndefined();
});
it("keeps five damage static on both seats, hides it on game over", () => {
  const s = check(42, 5, 1, 5);
  expect(lastStandSeats(s)).toEqual([0, 1]);
  expect(lastStandSeats(apply(s, collect))).toEqual([]);
  expect(lastStandSeats(apply(check(), heal))).toEqual([]);
});
it("keeps the threshold forecast during a pending assignment without claiming a hit", () => {
  const [a] = scene("tie"),
    b = apply(a, power);
  expect(facts(a, b).reversal?.attack).toBe(23);
  expect(strainedGuard(b)).toBe(true);
  expect(facts(b, b).reversal).toBeUndefined();
  const plan = preparePresentation(
    { querySelector: () => null } as unknown as HTMLElement,
    a,
    b,
    publicEvents(a, b, power),
    1,
    false,
    () => "",
    "Cinematic",
  );
  expect(plan.steps.map((s) => s.kind)).toEqual(["power"]);
  const lower = structuredClone(b);
  lower.attack!.shield += 10;
  facts(b, lower);
  expect(strainedGuard(lower)).toBe(false);
});
it("never draws a previous impact on another Persona or treats an earlier Heal as Miracle", () => {
  const a = check(),
    b = apply(a, power);
  b.players[0].field[1]!.id = "another";
  facts(a, b);
  expect(fractureVisible(b)).toBe(false);
  expect(facts(b, apply(b, heal)).repair).toBeUndefined();
  const early = apply(check(53, 4), power);
  expect(facts(early, apply(early, heal)).repair).toBeUndefined();
});
it("stops checks on deck exhaustion, with no simulated sixth impact", () => {
  const a = check(42, 3, 2);
  a.players[0].deck = [];
  const b = apply(a, collect);
  expect(b.phase).toBe("over");
  expect(facts(a, b).defeated).toBeUndefined();
  expect(facts(a, b).pulse).toBeUndefined();
});
it.each(presentations)(
  "keeps the committed state immutable and owns one collection on %s",
  (mode) => {
    const a = check(42),
      b = apply(a, collect),
      snapshot = structuredClone([a, b]);
    const plan = preparePresentation(
      { querySelector: () => null } as unknown as HTMLElement,
      a,
      b,
      publicEvents(a, b, collect),
      1,
      false,
      () => "",
      mode,
    );
    expect(plan.steps.filter((s) => s.kind === "final")).toHaveLength(1);
    expect(plan.played.owned.has("sixth")).toBe(true);
    expect([a, b]).toEqual(snapshot);
  },
);
