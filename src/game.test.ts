import { expect, it } from "vitest";
import { cards, teams, info, packs, validate } from "./cards";
import {
  start,
  apply,
  legal,
  offense,
  actor,
  ready,
  power,
  type State,
  type Move,
} from "./game";
import { decision, choose } from "./ai";
const card = (key: number) => ({ key, id: "x" + key });
function fixture(): State {
  const s = apply(start("Royal Paladin", 123, 0), { kind: "redraw", ids: [] });
  s.turn = 3;
  return s;
}
function run(seed: number) {
  let s = start(teams[seed % 2], seed, seed % 4 < 2 ? 0 : 1);
  for (let i = 0; i < 900 && s.phase !== "over"; i++) {
    s = apply(s, choose(decision(s)));
    for (const p of s.players) {
      const all = [
        ...p.hand,
        ...p.drop,
        ...p.soul,
        ...p.deck,
        ...p.damage,
        ...p.ride,
        ...p.field,
        ...(s.attack?.guards ?? []),
        s.check,
      ].filter((c) => c && c.id[0] === p.team[0]);
      if (all.length !== 54 || new Set(all.map((c) => c!.id)).size !== 54)
        throw Error("ownership seed " + seed + " " + s.phase);
    }
  }
  expect(s.phase).toBe("over");
  expect(legal(s)).toEqual([]);
  return s;
}
it("has exactly 476 base IDs and two starter lists", () => {
  expect(Object.keys(cards)).toHaveLength(476);
  for (const t of teams) {
    validate(t);
    const p = structuredClone(packs[t]);
    p.units.find(([k]) => k === p.ride[1])![1]++;
    expect(() => validate(t, p)).toThrow("Too many");
  }
});
it("completes 100 matches from both seats without losing or duplicating cards", () => {
  for (let i = 0; i < 100; i++) run(i);
}, 60000);
it("replays the same seed", () => expect(run(10)).toEqual(run(10)));
it("scores without opponent hand data or deck order", () => {
  const s = fixture(),
    view = decision(s);
  s.players[1].hand.reverse();
  s.players[1].deck.reverse();
  s.players[0].deck.reverse();
  expect(decision(s)).toEqual(view);
});
it("pays a ride cost, keeps the scout, and skips opening combat", () => {
  const s = apply(start("Kagero", 1, 0), { kind: "redraw", ids: [] });
  const n = apply(s, { kind: "ride", id: s.players[0].hand[0].id });
  expect(n.players[0].drop.length).toBe(1);
  expect(apply(n, { kind: "pick", value: 4 }).players[0].field[4]?.key).toBe(
    16,
  );
  expect(s.players[0].ride.length).toBe(3);
  expect(() => apply(n, { kind: "battle" })).toThrow();
});
it("checks grade on calls and allows an occupied circle to be replaced", () => {
  const s = fixture();
  s.phase = "main";
  const p = s.players[0];
  p.hand = [card(2), card(12)];
  p.field[0] = ready(card(44));
  expect(() => apply(s, { kind: "deploy", id: "x2", slot: 0 })).toThrow();
  expect(
    apply(s, { kind: "deploy", id: "x12", slot: 0 }).players[0].drop[0].key,
  ).toBe(44);
});
function battle() {
  const s = fixture();
  s.phase = "battle";
  const [p, q] = s.players;
  p.field[1] = ready(card(4));
  p.field[4] = ready(card(48));
  q.field[1] = ready(card(5));
  return s;
}
it("gives the full boost only if chosen, then allows a separate drive bonus", () => {
  const s = battle();
  expect(power(s, 0, 1)).toBe(11);
  expect(offense(s, 1, false)).toBe(11);
  expect(offense(s, 1, true)).toBe(19);
  s.players[0].deck.push(card(24));
  const guard = apply(s, { kind: "strike", from: 1, to: 1, boost: true });
  expect(actor(guard)).toBe(1);
  const check = apply(apply(guard, { kind: "pass" }), { kind: "reveal" });
  const boosted = apply(check, { kind: "power", slot: 1 });
  expect(offense(boosted, 1, true)).toBe(24);
  const critical = apply(boosted, { kind: "critical", slot: 1 });
  expect(critical.attack!.drive).toBe(1);
  expect(critical.players[0].hand.at(-1)?.key).toBe(24);
});
it("lets front units target across columns and prevents rear attacks", () => {
  const s = battle();
  s.players[0].field[0] = ready(card(2));
  s.players[1].field[2] = ready(card(14));
  expect(legal(s)).toContainEqual({
    kind: "strike",
    from: 0,
    to: 2,
    boost: false,
  });
  expect(() =>
    apply(s, { kind: "strike", from: 4, to: 1, boost: false }),
  ).toThrow();
});
it("holds guards until combat ends, including resting interceptors", () => {
  const s = battle();
  const [p, q] = s.players;
  p.field[0] = ready(card(4));
  q.field[2] = { ...ready(card(14)), rest: true };
  const g = apply(s, { kind: "strike", from: 0, to: 1, boost: false });
  const i = apply(g, { kind: "intercept", slot: 2 });
  expect(i.players[1].drop).toHaveLength(0);
  const n = apply(i, { kind: "pass" });
  expect(n.players[1].drop).toHaveLength(1);
  expect(n.phase).toBe("battle");
});
it("checks heal before six damage, otherwise ends only once", () => {
  const s = battle();
  s.phase = "damage";
  s.attack = {
    from: 1,
    to: 1,
    boost: false,
    damage: 1,
    drive: 0,
    guards: [],
    shield: 0,
    blocked: false,
  };
  const q = s.players[1];
  q.damage = q.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
  q.deck.push(card(53));
  const n = apply(apply(s, { kind: "reveal" }), { kind: "power", slot: 1 });
  expect(apply(n, { kind: "heal", slot: 0 }).players[1].damage).toHaveLength(5);
  q.deck.push(card(14));
  expect(apply(apply(s, { kind: "reveal" }), { kind: "collect" }).winner).toBe(
    0,
  );
});
it("rejects an unavailable cost and pays only selected damage", () => {
  const s = battle();
  s.phase = "main";
  s.players[0].damage = [1, 2, 3, 4].map((key) => ({
    ...card(key),
    up: key !== 1,
  }));
  const move: Move = {
    kind: "skill",
    effect: "ignite",
    slot: 1,
    target: -1,
    payment: [1, 2, 3],
  };
  expect(() => apply(s, { ...move, payment: [0, 1, 2] })).toThrow();
  const n = apply(s, move);
  expect(n.players[0].damage.some((c) => c.up)).toBe(false);
  expect(power(n, 0, 1)).toBe(16);
});
it("ends on the last card drawn", () => {
  const s = battle();
  s.players[1].deck = [card(22)];
  expect(apply(s, { kind: "end" }).winner).toBe(0);
});
it("removes the hand-ride card without a second discard and lets skipped grades stay in Ride", () => {
  const s = fixture(),
    p = s.players[0];
  p.hand = [card(42)];
  const n = apply(s, { kind: "handRide", id: "x42" });
  expect(n.players[0].hand).toHaveLength(0);
  expect(n.players[0].drop).toHaveLength(0);
  expect(n.players[0].ride).toHaveLength(3);
  expect(info(n.players[0].field[1]!).grade).toBe(1);
});
it("allows a sentinel to stop a hit while still giving the attacker a check", () => {
  const s = battle();
  s.players[1].hand = [card(15), card(22)];
  s.players[0].deck.push(card(14), card(22));
  let n = apply(s, { kind: "strike", from: 1, to: 1, boost: true });
  n = apply(n, { kind: "sentinel", id: "x15", discard: "x22" });
  n = apply(n, { kind: "pass" });
  for (let i = 0; i < 2; i++)
    n = apply(apply(n, { kind: "reveal" }), { kind: "collect" });
  expect(n.players[1].damage).toHaveLength(0);
  expect(n.players[1].drop).toHaveLength(2);
  expect(n.phase).toBe("battle");
});
it("Alfred adds formation power and can also receive a boost", () => {
  const s = battle();
  s.players[0].field[1] = ready(card(1));
  s.players[0].field[4] = ready(card(42));
  expect(offense(s, 1, false)).toBe(13);
  expect(offense(s, 1, true)).toBe(21);
  expect(legal(s).some((m) => m.kind === "strike" && m.boost)).toBe(true);
});
it("gives ignited Overlord one drive on its first and subsequent attacks", () => {
  const s = battle();
  s.phase = "main";
  s.players[0].damage = [1, 2, 3].map((key) => ({ ...card(key), up: true }));
  s.players[0].deck.push(card(42), card(43));
  s.players[1].field[2] = ready(card(22));
  let n = apply(s, {
    kind: "skill",
    effect: "ignite",
    slot: 1,
    target: -1,
    payment: [0, 1, 2],
  });
  n = apply(n, { kind: "battle" });
  n = apply(n, { kind: "strike", from: 1, to: 2, boost: false });
  n = apply(n, { kind: "pass" });
  expect(n.attack?.drive).toBe(1);
  n = apply(apply(n, { kind: "reveal" }), { kind: "collect" });
  expect(n.players[0].field[1]?.rest).toBe(false);
  expect(n.players[1].field[2]).toBeNull();
  expect(
    apply(n, { kind: "strike", from: 1, to: 1, boost: false }).attack?.drive,
  ).toBe(1);
});
