import { choose, decision } from "./ai";
import { it, expect } from "vitest";
import { queuePlacement } from "./abilities";

it("uses the rider’s nation for starters and the Persona’s nation on Ally placement", () => {
  for (const [starter, rider, allowed] of [
    [3, 54, true],
    [16, 66, true],
    [3, 66, false],
    [16, 54, false],
  ] as const) {
    const s = setup(rider);
    queuePlacement(s, 1, c(starter));
    expect(s.steps.some((step) => step.kind === "starter")).toBe(allowed);
    s.players[0].field[0] = u(2);
    queuePlacement(s, 0);
    expect(s.steps.some((step) => step.kind === "retire")).toBe(rider === 54);
  }
});
it("allows a Sentinel to protect and discard across clans within its nation", () => {
  const s = setup(4);
  s.phase = "battle";
  const q = s.players[1];
  q.field[1] = u(6);
  q.hand = [c(11), c(54), c(48), c(15)];
  const guarded = play(s, { kind: "strike", from: 1, to: 1 });
  expect(legal(guarded).filter((m) => m.kind === "sentinel")).toEqual([
    { kind: "sentinel", id: c(11).id, discard: c(54).id },
  ]);
});
it("includes same-nation cards from other clans in both grade-limited searches", () => {
  const s = setup();
  s.players[0].deck = [2, 6, 26, 42, 48, 66, 34, 69, 8].map(c);
  for (const [search, allowed] of [
    ["recruit", [2, 26, 42]],
    ["search", [48, 66, 69]],
  ] as const) {
    s.steps = [{ kind: "find", search }];
    expect(
      legal(s).flatMap((m) => (m.kind === "pick" ? [m.value] : [])),
    ).toEqual(allowed);
  }
});
import {
  apply,
  start,
  legal,
  power,
  ready,
  offense,
  type State,
  type Move,
} from "./game";
const c = (key: number) => ({ key, id: "a" + key });
const u = (k: number) => ready(c(k));
function setup(key = 1) {
  const s = start("Royal Paladin", 17, 0);
  s.phase = "main";
  s.turn = 5;
  const [p, q] = s.players;
  p.field[1] = u(key);
  q.field[1] = u(5);
  p.damage = [9, 10, 11, 12, 13].map((n) => ({ ...c(n), up: true }));
  return s;
}
function play(s: State, match: Partial<Move>) {
  const m = legal(s).find((m) =>
    Object.entries(match).every(([k, v]) => Reflect.get(m, k) === v),
  );
  expect(m, JSON.stringify(match)).toBeDefined();
  return apply(s, m!);
}
it("checks Randolf before guards change hand size", () => {
  const s = setup();
  const [p, q] = s.players;
  p.field[0] = u(41);
  q.field[0] = u(24);
  p.hand = [c(2), c(9)];
  q.hand = [c(49), c(5)];
  s.phase = "battle";
  const g = play(s, { kind: "strike", from: 0, to: 0 });
  const guarded = play(g, { kind: "guard", id: "a49" });
  expect(offense(guarded, 0, false)).toBe(8);
  expect(play(guarded, { kind: "pass" }).players[1].field[0]?.key).toBe(24);
  p.hand.push(c(21));
  expect(offense(play(s, { kind: "strike", from: 0, to: 0 }), 0, false)).toBe(
    11,
  );
});
it("offers both rows once on placement and checks the Ally grade", () => {
  const s = setup();
  const [p, q] = s.players;
  p.hand = [c(2)];
  q.field[0] = u(48);
  q.field[5] = u(22);
  const call = play(s, { kind: "deploy", slot: 2 });
  expect(
    legal(call)
      .filter((m) => m.kind === "skill")
      .map((m) => m.target),
  ).toEqual([5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
  const skipped = play(call, { kind: "skip" });
  expect(
    legal(skipped).some((m) => m.kind === "skill" && m.effect === "retire"),
  ).toBe(false);
  s.phase = "ride";
  p.field[1] = u(42);
  const ride = play(s, { kind: "handRide" });
  expect(legal(ride)).toContainEqual(
    expect.objectContaining({ effect: "retire", target: 0 }),
  );
  expect(
    play(ride, { kind: "skill", target: 5 }).players[1].field[5],
  ).toBeNull();
});
it("charges before search and handles a failed find", () => {
  const s = setup();
  const costs = legal(s).filter((m) => m.kind === "skill");
  expect(costs.every((m) => !("recruit" in m))).toBe(true);
  const paid = play(s, { kind: "skill" });
  expect(paid.players[0].damage.filter((c) => c.up)).toHaveLength(2);
  expect(legal(paid).some((m) => m.kind === "battle")).toBe(false);
  const n = play(paid, { kind: "skip" });
  expect(n.players[0].deck).not.toEqual(s.players[0].deck);
  expect(n.players[0].damage).toEqual(paid.players[0].damage);
});
it("allows repeated paid Gancelot boosts", () => {
  const s = setup(10);
  s.players[0].soul = [c(2)];
  const n = play(play(s, { kind: "skill" }), { kind: "skill" });
  expect(power(n, 0, 1)).toBe(21);
  expect(n.players[0].field[1]?.critical).toBe(3);
});
it("offers either trigger order, finishing the final check before deck loss", () => {
  const s = setup();
  s.phase = "battle";
  s.players[0].deck = [c(12)];
  const checked = play(play(play(s, { kind: "strike" }), { kind: "pass" }), {
    kind: "reveal",
  });
  expect(checked.winner).toBeUndefined();
  const crit = play(checked, { kind: "critical" });
  expect(play(crit, { kind: "power" }).winner).toBe(1);
});
it("keeps a matching starter in soul when declined", () => {
  const s = setup(3);
  s.phase = "ride";
  const n = play(play(s, { kind: "ride" }), { kind: "skip" });
  expect(n.players[0].soul.at(-1)?.key).toBe(3);
  expect(n.players[0].field[4]).toBeNull();
});
it("uses three named units for Llew's superior ride", () => {
  const s = setup(42),
    p = s.players[0];
  p.field[0] = u(12);
  p.field[4] = u(3);
  p.field[5] = u(46);
  p.deck.push(c(2));
  let paid = play(s, { effect: "ascend" });
  for (const value of [0, 4, 5]) paid = play(paid, { kind: "pick", value });
  const n = play(paid, { kind: "pick", value: 2 });
  expect(n.players[0].soul.map((c) => c.key).sort()).toEqual([12, 3, 42, 46]);
  expect(n.players[0].field[1]?.key).toBe(2);
  expect(n.players[0].ride).toEqual(p.ride);
});
it("offers a zero shield call even if the sentinel cannot pay", () => {
  const s = setup();
  s.phase = "battle";
  s.players[1].hand = [c(15), c(9)];
  const g = play(s, { kind: "strike" });
  expect(legal(g).filter((m) => m.kind === "guard")).toHaveLength(2);
  expect(legal(g).some((m) => m.kind === "sentinel")).toBe(false);
});

it("finishes Draw before assigning power and doesn't draw twice", () => {
  const s = setup();
  s.phase = "battle";
  const p = s.players[0];
  p.deck.push(c(22), c(45));
  const check = play(play(play(s, { kind: "strike" }), { kind: "pass" }), {
    kind: "reveal",
  });
  const first = play(check, { kind: "drawTrigger" });
  expect(first.players[0].hand.at(-1)?.key).toBe(22);
  expect(legal(first).every((m) => m.kind === "power")).toBe(true);
  expect(play(first, { kind: "power" }).players[0].hand.length).toBe(
    p.hand.length + 2,
  );
});
it("makes Aleph's superior ride and restores precisely its named Soul cards", () => {
  const s = setup(14),
    p = s.players[0];
  p.field[0] = u(48);
  p.field[5] = u(24);
  p.deck.push(c(5));
  p.soul = [c(11)];
  let n = play(s, { effect: "ascend" });
  for (const value of [0, 5, 5]) n = play(n, { kind: "pick", value });
  expect(n.players[0].field[1]?.key).toBe(5);
  n = play(n, { effect: "fury" });
  expect(power(n, 0, 1)).toBe(14);
  n = play(n, { effect: "restore" });
  expect(n.players[0].damage.every((d) => d.up)).toBe(true);
  expect(n.players[0].soul).toEqual([c(11)]);
});
it("limits Vortex to three selected Allies after both payments", () => {
  const s = setup(13);
  const [p, q] = s.players;
  p.soul = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(c);
  for (const i of [0, 2, 3, 4]) q.field[i] = u(22);
  let n = play(s, { effect: "vortex" });
  for (let i = 0; i < 8; i++) n = play(n, { kind: "pick", value: 1 });
  expect(n.players[0].soul).toEqual([c(1)]);
  for (const value of [0, 2, 4]) n = play(n, { kind: "pick", value });
  expect(n.players[1].field[3]).toBeTruthy();
  expect(n.steps).toEqual([]);
});
it("offers an on-hit sweep before damage and charges at Main start", () => {
  const s = setup(9);
  s.phase = "ride";
  s.players[0].soul = Array.from({ length: 7 }, (_, i) => c(i + 1));
  s.players[1].field[3] = u(16);
  let n = play(s, { kind: "main" });
  expect(power(n, 0, 1)).toBe(13);
  n.players[0].deck.push(c(2), c(21));
  n = play(play(play(n, { kind: "battle" }), { kind: "strike" }), {
    kind: "pass",
  });
  for (let i = 0; i < 2; i++)
    n = play(play(n, { kind: "reveal" }), { kind: "collect" });
  expect(n.phase).toBe("damage");
  n = play(n, { effect: "sweep" });
  for (let i = 0; i < 8; i++) n = play(n, { kind: "pick", value: 0 });
  expect(n.players[1].field[3]).toBeNull();
  expect(legal(n)).toEqual([{ kind: "reveal" }]);
});
it("Gancelot exchanges from hand without a call, then shuffles", () => {
  const s = setup(42);
  s.players[0].hand = [c(10)];
  s.players[0].deck.push(c(2));
  const n = play(play(s, { effect: "exchange" }), { kind: "pick", value: 2 });
  expect(n.players[0].hand.map((c) => c.key)).toEqual([2]);
  expect(n.players[0].deck.some((c) => c.key === 10)).toBe(true);
});
it("Overlord keeps full power alone and restands through multiple Ally hits", () => {
  const s = setup(4);
  const [p, q] = s.players;
  expect(power(s, 0, 1)).toBe(11);
  p.field[3] = u(48);
  q.field[0] = u(21);
  q.field[2] = u(2);
  p.deck.push(c(42), c(48));
  let n = play(play(s, { effect: "ignite" }), { kind: "battle" });
  for (const to of [0, 2]) {
    n = play(play(n, { kind: "strike", to }), { kind: "pass" });
    expect(n.attack?.drive).toBe(1);
    n = play(play(n, { kind: "reveal" }), { kind: "collect" });
    expect(n.players[0].field[1]?.rest).toBe(false);
  }
  expect(play(n, { kind: "strike" }).attack?.drive).toBe(1);
});

it("AI builds the named Aleph ride from hand when its cost is available", () => {
  let s = setup(14);
  s.players[0].hand = [c(24), c(48)];
  s.players[0].deck.push(c(5));
  for (let i = 0; i < 6; i++) s = apply(s, choose(decision(s)));
  expect(s.players[0].field[1]?.key).toBe(5);
});
it("pays before exposing any eligible card, even with no available search result", () => {
  const s = setup(1);
  s.players[0].deck = [c(1), c(10)];
  const before = decision(s);
  s.players[0].deck = [c(2), c(41)];
  expect(decision(s)).toEqual(before);
});
