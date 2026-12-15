import { expect, it } from "vitest";
import { policy } from "./ai";
import { actor, apply, legal, ready, start, type State } from "./game";
import { roster } from "./roster";
import { checkDeck } from "./workshop";

const strategy = (anchor: number) => roster.find((r) => r.anchor === anchor)!;
const unit = (key: number, id = "unit" + key) => ready({ key, id });
const cards = (...keys: number[]) =>
  keys.map((key, i) => ({ key, id: "card" + i }));
function board(anchor: number, ...hand: number[]) {
  const { deck } = strategy(anchor);
  const s = start(deck.team, 905, 0, [deck, roster[1].deck]);
  s.phase = "main";
  s.turn = 7;
  s.players[0].field[1] = unit(anchor);
  s.players[1].field[1] = unit(4, "enemy");
  s.players[0].hand = cards(...hand);
  return s;
}
function choose(s: State, anchor: number) {
  const m = policy(s, strategy(anchor).difficulty, anchor);
  if (m.kind !== "redraw") expect(legal(s)).toContainEqual(m);
  return m;
}
function damage(s: State, n: number) {
  s.players[0].damage = s.players[0].deck
    .splice(0, n)
    .map((c) => ({ ...c, up: true }));
}

it("has twelve distinct legal decks across all four tiers", () => {
  expect(roster.map((r) => r.difficulty)).toEqual([
    0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 3,
  ]);
  expect(new Set(roster.map((r) => r.deck.id)).size).toBe(12);
  for (const { deck, anchor } of roster) {
    expect(deck.ride[3]).toBe(anchor);
    checkDeck(deck);
  }
});

it.each(roster)(
  "anchor $anchor makes legal independent redraw, main and attack decisions",
  ({ deck, anchor }) => {
    const s = start(deck.team, 11, 0, [deck, roster[1].deck]);
    s.redrawSeat = 0;
    const main = board(anchor, ...deck.units.slice(-4).map(([key]) => key));
    const battle = structuredClone(main);
    battle.phase = "battle";
    battle.players[0].field[0] = unit(deck.ride[2]);
    for (const state of [s, main, battle]) {
      const move = choose(state, anchor);
      const hidden = structuredClone(state);
      hidden.players[1].hand = cards(1, 1, 1, 1, 1);
      hidden.players[1].deck.reverse();
      hidden.players[0].deck.reverse();
      hidden.seed = 997;
      expect(choose(hidden, anchor)).toEqual(move);
      expect(() => apply(state, move)).not.toThrow();
    }
  },
);
it("Alfred recruits to develop the field before spending the last hand card", () => {
  const s = board(1, 21);
  damage(s, 3);
  expect(choose(s, 1)).toMatchObject({ kind: "skill", effect: "recruit" });
});
it("Overlord ignites and targets a vulnerable Ally before the Persona", () => {
  const s = board(4);
  damage(s, 3);
  s.players[1].field[2] = unit(22);
  const m = choose(s, 4);
  expect(m).toMatchObject({ kind: "skill", effect: "ignite" });
  const t = apply(s, m);
  t.phase = "battle";
  expect(choose(t, 4)).toMatchObject({ kind: "strike", from: 1, to: 2 });
});
it("Asura attacks with an Ally to set up Stand", () => {
  const s = board(8);
  s.phase = "battle";
  s.players[0].field[0] = unit(28);
  expect(choose(s, 8)).toMatchObject({ kind: "strike", from: 0 });
});
it("Soul Saver rides again to spend five Soul on ready Allies", () => {
  const s = board(2004, 2004);
  s.phase = "ride";
  const p = s.players[0];
  p.soul = cards(3039, 3073, 3007, 2030);
  p.field[0] = unit(21);
  p.field[2] = unit(3005);
  const m = choose(s, 2004);
  expect(m.kind).toBe("handRide");
  const t = apply(s, m);
  expect(t.steps[0]).toMatchObject({ mode: "vent", remaining: 5 });
  expect(choose(t, 2004).kind).toBe("pick");
});
it("Amaterasu holds four cards to keep the Power bonus", () => {
  const s = board(6, 54, 25, 17, 19);
  s.players[0].field[0] = unit(26);
  s.players[0].field[2] = unit(17);
  expect(choose(s, 6).kind).toBe("battle");
});
it("Phantom Blaster Dragon sacrifices a cheap booster before a front attacker", () => {
  const s = board(4001);
  const p = s.players[0];
  damage(s, 2);
  p.field[0] = unit(4025);
  p.field[2] = unit(4009);
  p.field[3] = unit(4045);
  p.field[5] = unit(4048);
  const t = apply(s, choose(s, 4001));
  expect(t.steps[0]).toMatchObject({ mode: "retire", remaining: 3 });
  expect(choose(t, 4001)).toMatchObject({ kind: "pick", value: 5 });
});
it("Perfect Raizer sets up the fourth Raizer before riding", () => {
  const s = board(6001, 60, 6017);
  s.players[0].field[1] = unit(6003);
  s.players[0].soul = cards(6020, 6017);
  expect(choose(s, 6001)).toMatchObject({
    kind: "deploy",
    id: "card1",
    slot: 3,
  });
});
it("Pacifica cycles a spare grade 3 and keeps a Sentinel", () => {
  const s = board(7001, 7007, 7008, 7021);
  s.steps = [
    {
      kind: "effect",
      mode: "return",
      key: 7001,
      seat: 0,
      remaining: 1,
      optional: false,
    },
  ];
  expect(choose(s, 7001)).toMatchObject({ kind: "pick", value: 1 });
});
it("Tsukuyomi uses the visible five-card check and orders Critical before a normal card", () => {
  const s = board(3006);
  const p = s.players[0];
  p.deck = cards(26, 56, 3007, 3071);
  const source = unit(3073);
  s.steps = [
    {
      kind: "effect",
      mode: "library",
      key: 3073,
      seat: 0,
      optional: true,
      remaining: 1,
      sequence: {
        ops: ["?search", "order"],
        slot: 1,
        card: source,
        used: [],
        ids: p.deck.map((c) => c.id),
      },
    },
  ];
  const m = choose(s, 3006);
  expect(m).toMatchObject({ kind: "pick", value: 2 });
  const t = apply(s, m);
  expect(t.players[0].field[1]?.key).toBe(3007);
  expect(choose(t, 3006)).toMatchObject({ kind: "pick", value: 1 });
});
it("Majesty keeps its only Blaster Blade in hand by using the Ride Deck", () => {
  const s = board(5002, 2, 3005);
  s.phase = "ride";
  s.players[0].field[1] = unit(5015);
  expect(choose(s, 5002)).toEqual({ kind: "ride", id: "card1" });
});
it("Majesty searches for the missing Blaster", () => {
  const s = board(5002, 5003);
  damage(s, 2);
  const p = s.players[0];
  p.field[0] = unit(2);
  p.deck = cards(2, 4024, 4048);
  let t = apply(s, choose(s, 5002));
  for (let i = 0; i < 2; i++) t = apply(t, choose(t, 5002));
  expect(choose(t, 5002)).toMatchObject({ kind: "pick", value: 1 });
});
it("The End retains its copy through redraw and ride and reserves Flip 2 for the hit", () => {
  const s = board(5005, 5005, 3019);
  const p = s.players[0];
  s.phase = "redraw";
  expect(choose(s, 5005)).toEqual({ kind: "redraw", ids: ["card1"] });
  s.phase = "ride";
  p.field[1] = unit(5038);
  expect(choose(s, 5005)).toEqual({ kind: "ride", id: "card1" });
  s.phase = "main";
  p.field[1] = unit(5005);
  p.hand = cards(5005);
  p.field[0] = unit(4);
  s.players[1].field[2] = unit(22);
  damage(s, 3);
  expect(choose(s, 5005).kind).toBe("battle");
  s.phase = "battle";
  const m = choose(s, 5005);
  expect(m).toMatchObject({ kind: "strike", from: 1, to: 2 });
  let t = apply(apply(s, m), { kind: "pass" });
  for (let n = 0; n < 15 && t.players[0].field[1]?.rest; n++) {
    expect(actor(t)).toBe(0);
    t = apply(t, choose(t, 5005));
  }
  expect(t.players[0].field[1]?.rest).toBe(false);
  expect(t.players[0].damage.filter((d) => d.up)).toHaveLength(1);
});
it("The End uses Perfect Guard against lethal and keeps the copy for its next attack", () => {
  const s = board(5005, 5005, 15, 48);
  s.phase = "battle";
  s.active = 1;
  s.players[1].field[1]!.bonus = 20;
  damage(s, 5);
  const t = apply(s, { kind: "strike", from: 1, to: 1, boost: false });
  expect(choose(t, 5005)).toEqual({
    kind: "sentinel",
    id: "card1",
    discard: "card2",
  });
});
it("Phantom Blaster Overlord sets up the Crossride and protects the base from Vent", () => {
  const s = board(5004, 4001, 5004, 5004);
  s.phase = "ride";
  const p = s.players[0];
  p.field[1] = unit(4024);
  expect(choose(s, 5004)).toEqual({ kind: "handRide", id: "card0" });
  p.field[1] = unit(5004);
  p.soul = cards(4001, 4024);
  s.steps = [
    {
      kind: "effect",
      key: 5037,
      mode: "vent",
      seat: 0,
      remaining: 1,
      optional: true,
    },
  ];
  expect(choose(s, 5004)).toMatchObject({ kind: "pick", value: 1 });
  p.soul.pop();
  expect(choose(s, 5004).kind).toBe("skip");
});
