import { it, expect } from "vitest";
import { groups } from "./picker";
import { policy } from "./ai";
import { view, newMatch } from "./session";
import { cards, teams } from "./cards";
import {
  actor,
  apply,
  legal,
  offense,
  power,
  ready,
  start,
  support,
  type State,
} from "./game";

const c = (key: number, id = "c" + key) => ({ key, id });
const u = (key: number, id?: string) => ready(c(key, id));
const many = (n: number, tag: string) =>
  Array.from({ length: n }, (_, i) => c(42, tag + i));
function setup(key: number) {
  const s = start(teams[0], 21, 0);
  s.turn = 7;
  s.phase = "main";
  s.active = 0;
  for (const [i, p] of s.players.entries()) {
    p.field[1] = u(i ? 5 : key, "leader" + i);
    p.hand = [];
    p.deck = many(20, "deck" + i);
    p.damage = many(5, "d" + i).map((card) => ({ ...card, up: true }));
    p.soul = many(8, "s" + i);
  }
  s.players[1].field[0] = u(7, "victim");
  return s;
}
function pick(s: State, ...indices: number[]) {
  for (const value of indices) s = apply(s, { kind: "pick", value });
  return s;
}
function skill(s: State, effect: string) {
  return apply(
    s,
    legal(s).find((m) => m.kind === "skill" && m.effect === effect)!,
  );
}
function strike(s: State, from = 0, boost = false) {
  s.phase = "battle";
  s.players[0].field[1]!.noDrive = true;
  return apply(s, { kind: "strike", from, to: 0, boost });
}
const pass = (s: State) => apply(s, { kind: "pass" });
function call(s: State, key: number) {
  s.players[0].hand.push(c(key));
  return apply(s, { kind: "deploy", id: c(key).id, slot: 0 });
}
function main(s: State) {
  s.phase = "ride";
  return apply(s, { kind: "main" });
}
it("distinguishes printed vanilla units from missing abilities", () => {
  expect(
    Object.values(cards)
      .filter((c) => c.key <= 80 && !c.skills.length)
      .map((c) => c.key),
  ).toEqual([21, 22, 26, 30, 38, 40, 42, 48, 54, 60, 66, 67, 75, 77, 80]);
  for (const k of [11, 15, 19])
    expect(cards[k].skills.map((x) => x.timing)).toEqual(["CONT", "AUTO"]);
  expect(cards[6].skills.map((x) => x.timing)).toEqual([
    "CONT",
    "AUTO",
    "AUTO",
  ]);
});
it("lets Llew use a second copy as material", () => {
  const s = setup(42),
    f = s.players[0].field;
  f[0] = u(12);
  f[2] = u(12, "other");
  f[3] = u(3);
  f[4] = u(46);
  const next = pick(skill(s, "ascend"), 2, 3, 4);
  expect(next.players[0].field[0]?.key).toBe(12);
  expect(next.steps[0]).toMatchObject({ kind: "find", search: "bladeRide" });
});
it("separates Amaterasu's continuous bonus from the Main phase and private inspection", () => {
  const s = setup(6);
  s.players[0].hand = many(4, "h");
  expect(power(s, 0, 1)).toBe(15);
  const t = pick(main(s), 1);
  expect(t.players[0].soul.at(-1)?.id).toBe("deck019");
  expect(t.players[0].deck[0].id).toBe("deck018");
  expect(t.log.join(" ")).not.toContain("Marron");
  t.active = 1;
  expect(power(t, 0, 1)).toBe(11);
});
it("checks Cocoa's nation and preserves the top card on request", () => {
  expect(pick(call(setup(6), 7), 0).players[0].deck.at(-1)?.id).toBe("deck019");
  expect(call(setup(5), 7).steps).toEqual([]);
});
it.each([6, 28, 36])(
  "resolves the full Flip 5 and Vent 8 for %i only after a hit",
  (key) => {
    let s = setup(key);
    s.players[0].field[3] = u(42);
    s.players[0].field[3]!.rest = true;
    s.players[1].field[3] = u(48);
    s = pass(strike(s, 1));
    expect(
      apply(s, { kind: "skip" }).players[0].damage.every((d) => d.up),
    ).toBe(true);
    if (key === 36) s = skill(s, "sweep");
    else {
      s = pick(s, 0);
      expect(legal(s)).not.toContainEqual({ kind: "skip" });
      s = pick(s, 1, 2, 3, 4);
    }
    s = pick(s, ...Array(8).fill(0));
    expect(s.players[0].soul).toHaveLength(0);
    expect(s.players[0].damage.every((d) => !d.up)).toBe(true);
    if (key === 6) expect(pick(s, 4).players[0].hand).toHaveLength(4);
    if (key === 28)
      expect(s.players[0].field.every((v) => !v || !v.rest)).toBe(true);
    if (key === 36) expect(s.players[1].field[3]).toBeNull();
  },
);
it("Asura Kaiser checks the revealed grade and nation, then resumes drive", () => {
  const s = setup(8),
    p = s.players[0];
  expect(power(s, 0, 1)).toBe(9);
  p.field[0] = u(60);
  p.field[0]!.rest = true;
  expect(power(s, 0, 1)).toBe(11);
  p.deck.push(c(5), c(28));
  s.phase = "battle";
  let t = apply(
    pass(apply(s, { kind: "strike", from: 1, to: 1, boost: false })),
    { kind: "reveal" },
  );
  t = pick(t, 0);
  expect(t.players[0].field[0]?.rest).toBe(false);
  t = apply(apply(t, { kind: "collect" }), { kind: "reveal" });
  expect(t.steps).toEqual([]);
});
it.each([17, 25])("draws one on Ally hit for %i", (key) => {
  const s = setup(6);
  s.players[0].field[0] = u(key);
  expect(pick(pass(strike(s)), 0, 2).players[0].hand).toHaveLength(1);
});
it("Apollon as Persona draws two and shuffles only the chosen copy back", () => {
  const s = pick(pass(strike(setup(25), 1)), 0, 1);
  expect(s.players[0].hand).toHaveLength(2);
  const t = pick(s, 1);
  expect(t.players[0].hand[0].id).toBe("deck019");
  expect(t.players[0].deck).toContainEqual(c(42, "deck018"));
});
it.each([18, 35, 68])(
  "locks the attack condition at declaration for %i",
  (key) => {
    const s = setup(key);
    s.players[0].hand = many(4, "h");
    const t = strike(s, 1);
    t.players[0].hand = [];
    expect(offense(t, 1, false)).toBe(cards[key].power + 3);
    expect(power(pass(t), 0, 1)).toBe(cards[key].power);
  },
);
it.each([20, 74])("pays Vent and returns %i even when guarded", (key) => {
  const s = setup(71);
  s.players[0].field[0] = u(key);
  s.players[1].hand = [c(3), c(24)];
  let t = pick(strike(s), 2);
  expect(offense(t, 0, false)).toBe(cards[key].power + 5);
  for (const k of [3, 24]) t = apply(t, { kind: "guard", id: c(k).id });
  t = pass(t);
  expect(t.battles?.at(-1)?.outcome).toBe("Blocked");
  expect(t.players[0].field[0]).toBeNull();
  expect(t.players[0].deck).toContainEqual(c(key));
});
it.each([
  [27, 54],
  [32, 60],
  [78, 77],
])(
  "calls starter %i on same nation ride and resolves its Ally skill",
  (key, next) => {
    let s = setup(key);
    s.phase = "ride";
    s.players[0].hand = [c(next)];
    s = pick(apply(s, { kind: "handRide", id: c(next).id }), 4);
    expect(s.players[0].field[4]?.key).toBe(key);
    if (key === 78) {
      const p = skill(s, "mill").players[0];
      expect(p.soul.at(-1)?.key).toBe(78);
      expect(p.drop.map((c) => c.id)).toEqual([
        "deck019",
        "deck018",
        "deck017",
      ]);
      return;
    }
    expect(support(s, 1)).toBe(6);
    const t = apply(pass(strike(s, 1, true)), { kind: "end" });
    expect(t.players[0].field[4]).toBeNull();
    expect(t.players[0].deck.some((c) => c.key === key)).toBe(true);
  },
);
it.each([28, 59, 62])("chooses a face-down damage card for %i", (key) => {
  const s = setup(28);
  s.players[0].damage[3].up = false;
  const t = key === 28 ? main(s) : call(s, key);
  expect(legal(t)).toEqual([{ kind: "pick", value: 3 }]);
  expect(pick(t, 3).players[0].damage[3].up).toBe(true);
});
it.each([0, 1])(
  "Brutal Jack can attack freely and retains each boost bonus in slot %i",
  (slot) => {
    const s = setup(slot === 1 ? 29 : 8);
    if (slot === 0) s.players[0].field[0] = u(29);
    s.players[0].field[slot + 3] = u(42);
    s.players[0].damage = [];
    expect(cards[29].skills).toMatchObject([
      { timing: "AUTO", zone: "Field", duration: "turn" },
    ]);
    expect(offense(s, slot, false)).toBe(11);
    expect(offense(s, slot, true)).toBe(24);
    const t = strike(s, slot, true);
    expect(power(t, 0, slot)).toBe(16);
    expect(offense(t, slot, true)).toBe(24);
    const after = pass(t);
    expect(power(after, 0, slot)).toBe(16);
    after.players[0].field[slot]!.rest = false;
    after.players[0].field[slot + 3]!.rest = false;
    after.players[1].field[0] = u(7, "new-target");
    const next = pass(strike(after, slot, true));
    expect(power(next, 0, slot)).toBe(21);
    expect(power(apply(next, { kind: "end" }), 0, slot)).toBe(11);
  },
);
it("Brutal Jack can attack without a booster or payment", () => {
  const s = setup(29);
  s.players[0].damage = [];
  expect(power(strike(s, 1), 0, 1)).toBe(11);
});
it.each([
  [31, 30],
  [72, 71],
])("only grants the named boost to %i's partner", (key, partner) => {
  const s = setup(partner);
  s.players[0].field[4] = u(key);
  expect(support(s, 1)).toBe(10);
  s.players[0].field[1] = u(5);
  expect(support(s, 1)).toBe(6);
});
it("resolves Deathrex's forced retirement, then Blightops' optional search", () => {
  const s = setup(33);
  s.players[0].field[2] = u(34);
  s.players[0].deck.push(c(67));
  const t = strike(s, 1);
  expect(offense(t, 1, false)).toBe(16);
  expect(actor(t)).toBe(0);
  expect(legal(t)).toEqual([{ kind: "pick", value: 2 }]);
  const r = pick(t, 2, 4, 67);
  expect(actor(r)).toBe(1);
  expect(offense(r, 1, false)).toBe(21);
  expect(power(pass(r), 0, 1)).toBe(16);
  expect(r.players[0].hand).toContainEqual(c(67));
});
it("routes Blightops to its owner after retirement by an enemy attack", () => {
  const s = setup(5);
  s.players[1].field[0] = u(34);
  const t = pass(strike(s, 1));
  expect(actor(t)).toBe(1);
  expect(actor(pick(t, 0))).toBe(1);
  expect(actor(apply(pick(t, 0), { kind: "skip" }))).toBe(0);
});
it.each([35, 69])("uses the opponent's choice for %i's discard", (key) => {
  const s = setup(5);
  s.players[0].field[0] = u(key === 35 ? 35 : 22);
  s.players[0].field[3] = u(69);
  s.players[1].hand = [c(24), c(45)];
  const t = pick(pass(strike(s, 0, key === 69)), 0);
  expect(actor(t)).toBe(1);
  expect(pick(t, 1).players[1].hand).toEqual([c(24)]);
});
it("waits for guard confirmation before Hagakure's payment and attacker discard", () => {
  const s = setup(5);
  s.players[0].hand = [c(48)];
  s.players[1].hand = [c(70)];
  const t = apply(strike(s, 1), { kind: "guard", id: c(70).id });
  expect(t.steps).toEqual([]);
  const cost = pass(t);
  expect(actor(cost)).toBe(1);
  const r = pick(cost, 0);
  expect(actor(r)).toBe(0);
  const after = pick(r, 0);
  expect(after.players[0].hand).toHaveLength(0);
  expect(after.phase).toBe("battle");
});
it("rides Monster Frank from Drop only at grade two", () => {
  const s = setup(5);
  s.players[0].drop = [c(37)];
  expect(
    legal(s).some((m) => m.kind === "skill" && m.effect === "revive"),
  ).toBe(false);
  s.players[0].field[1] = u(2);
  const p = skill(s, "revive").players[0];
  expect(p.field[1]?.key).toBe(37);
  expect(p.soul.at(-1)?.key).toBe(2);
  expect(p.damage.filter((d) => !d.up)).toHaveLength(3);
});
it.each([39, 79])("freezes one Ally for one Stand phase only for %i", (key) => {
  const s = setup(39);
  s.players[1].field[0]!.rest = true;
  s.players[1].field[1]!.rest = true;
  expect(power(s, 0, 1)).toBe(14);
  let t = apply(apply(pick(call(s, key), 1, 3, 0), { kind: "battle" }), {
    kind: "end",
  });
  expect(t.players[1].field[0]?.rest).toBe(true);
  expect(t.players[1].field[1]?.rest).toBe(false);
  t.active = 0;
  t.phase = "battle";
  expect(apply(t, { kind: "end" }).players[1].field[0]?.rest).toBe(false);
});
it("locks Milk's boost on the Persona only", () => {
  const s = setup(6);
  s.players[0].field[4] = u(55);
  s.players[0].hand = many(4, "h");
  const t = strike(s, 1, true);
  t.players[0].hand = [];
  expect(support(t, 1)).toBe(10);
});
it("offers optional Essence on Blue Dust hit", () => {
  const s = setup(71);
  const t = pass(strike(s, 1));
  expect(pick(t, 1).players[0].soul).toHaveLength(9);
  expect(apply(t, { kind: "skip" }).players[0].soul).toHaveLength(8);
});
it.each([73, 76])("moves %i from guard to Soul once", (key) => {
  const s = setup(6);
  s.players[1].hand = [c(key)];
  const p = pass(apply(strike(s, 1), { kind: "guard", id: c(key).id }))
    .players[1];
  expect(p.soul.at(-1)?.key).toBe(key);
  expect(p.drop).toEqual([]);
});

it("orders Cocoa and the starter and shows the inspected card only to its owner", () => {
  const s = setup(3);
  s.phase = "ride";
  s.players[0].hand = [c(7)];
  const t = apply(s, { kind: "handRide", id: c(7).id });
  expect(t.steps[0].kind).toBe("priority");
  const state = pick(t, 1);
  const match = { ...newMatch({ id: "test", team: teams[0], seed: 1 }), state };
  expect(view(match, 0).inspected?.id).toBe("deck019");
  expect(view(match, 1).inspected).toBeUndefined();
  const r = pick(state, 1, 3);
  expect(r.players[0].field[3]?.key).toBe(3);
  expect(r.phase).toBe("main");
});
it("checks relative hand sizes again after the first discard", () => {
  const s = setup(5);
  s.players[0].field[0] = u(35);
  s.players[0].field[3] = u(69);
  s.players[1].hand = [c(24)];
  const t = pass(strike(s, 0, true));
  expect(t.steps[0].kind).toBe("priority");
  const r = pick(t, 0, 2, 0);
  expect(r.steps).toHaveLength(0);
  expect(r.players[0].damage.filter((d) => !d.up)).toHaveLength(1);
});
it("allows manual Vent from the gallery and automated selection before guard", () => {
  const s = setup(71);
  s.players[0].field[0] = u(74);
  s.phase = "battle";
  const t = apply(s, { kind: "strike", from: 0, to: 1, boost: false });
  expect(groups(t).map((g) => g.card.id)).toEqual(
    s.players[0].soul.map((c) => c.id),
  );
  for (const level of [0, 1, 2])
    expect(actor(apply(t, policy(t, level)))).toBe(1);
});
it("selects only Shieldon in Blightops' gallery", () => {
  const s = setup(33);
  s.players[0].field[2] = u(34);
  s.players[0].deck.push(c(67));
  const t = pick(strike(s, 1), 2, 0);
  expect(groups(t).map((g) => g.card.key)).toEqual([67]);
  expect(apply(t, { kind: "skip" }).players[0].hand).toHaveLength(0);
});

it("Deathrex gains the turn bonus before guard, even if blocked, and loses it at end of turn", () => {
  const s = setup(33);
  s.players[0].field[4] = u(48);
  s.players[1].hand = [c(3), c(24)];
  let t = pick(strike(s, 1, true), 4);
  expect(t.attack?.boost).toBe(false);
  expect(offense(t, 1, true)).toBe(21);
  for (const key of [3, 24]) t = apply(t, { kind: "guard", id: c(key).id });
  t = pass(t);
  expect(t.battles?.at(-1)?.outcome).toBe("Blocked");
  expect(power(t, 0, 1)).toBe(16);
  expect(power(apply(t, { kind: "end" }), 0, 1)).toBe(11);
});
it("Deathrex keeps only the battle bonus with no Ally to retire", () => {
  const t = strike(setup(33), 1);
  expect(t.steps).toEqual([]);
  expect(offense(t, 1, false)).toBe(16);
  expect(power(pass(t), 0, 1)).toBe(11);
});
it.each([0, 1])(
  "Voidmaster can Flip even with a larger hand from slot %i",
  (slot) => {
    const s = setup(35);
    if (slot === 0) s.players[0].field[0] = u(35);
    s.players[0].hand = many(4, "owner");
    s.players[1].hand = [c(24), c(45)];
    const t = pass(strike(s, slot));
    expect(t.battles?.at(-1)?.attack).toBe(slot === 1 ? 14 : 11);
    expect(apply(t, { kind: "skip" }).players[1].hand).toHaveLength(2);
    const cost = pick(t, 3);
    expect(actor(cost)).toBe(1);
    expect(cost.players[0].damage[3].up).toBe(false);
    expect(pick(cost, 1).players[1].hand).toEqual([c(24)]);
  },
);
it("Voidmaster cannot force a discard on a miss or without face-up damage", () => {
  const s = setup(35);
  s.players[1].hand = [c(24), c(45)];
  const t = pass(apply(strike(s, 1), { kind: "guard", id: c(24).id }));
  expect(t.steps).toEqual([]);
  s.players[0].damage = [];
  expect(pass(strike(s, 1)).steps).toEqual([]);
});
