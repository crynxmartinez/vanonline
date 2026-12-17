import { it, expect } from "vitest";
import { apply, legal, ready, start, type State } from "./game";
import { cards, teams } from "./cards";
import { offense } from "./battle";
const card = (key: number, id = String(key)) => ({ key, id });
const unit = (key: number, id?: string) => ready(card(key, id));
function setup(key = 2004) {
  const s = start(teams[0], 11, 0);
  s.turn = 7;
  s.active = 0;
  s.phase = "main";
  for (const [i, p] of s.players.entries()) {
    p.approvedSet = true;
    p.roundTwo = true;
    p.field = [null, unit(i ? 21 : key, "P" + i), null, null, null, null];
    p.deck = Array.from({ length: 25 }, (_, j) => card(42, "D" + i + "-" + j));
    p.soul = p.deck.splice(0, 8);
    p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
    p.hand = [card(42, "H" + i)];
    p.drop = [];
  }
  return s;
}
const act = (s: State, slot = 1, target = -1) =>
  legal(s).find(
    (m) =>
      m.kind === "skill" &&
      m.effect === "approved" &&
      m.slot === slot &&
      m.target === target,
  );
const use = (s: State, slot = 1, target = -1) =>
  apply(s, act(s, slot, target)!);
function pick(s: State, ...args: number[]) {
  for (const value of args) s = apply(s, { kind: "pick", value });
  return s;
}
function attack(s: State, from = 0, to = 1, boost = false) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to, boost });
}
it("Monster Frank can use either cost, never both, and is capped by name", () => {
  const s = setup(21),
    p = s.players[0];
  p.drop = [card(37, "frank"), card(37, "other")];
  const n = pick(use(s, -2, 0), 1, 0);
  expect(n.players[0].field[1]).toMatchObject({ id: "frank", rest: false });
  expect(n.players[0].damage.filter((d) => d.up)).toHaveLength(4);
  expect(n.players[0].drop).toHaveLength(4);
  n.players[0].field[1] = unit(21);
  expect(act(n, -2, 0)).toBeUndefined();
  const normal = pick(use(s, -2, 1), 2, 0, 1);
  expect(normal.players[0].field[1]?.id).toBe("other");
  expect(normal.players[0].drop).toHaveLength(1);
});
it("Soul Saver vents five and grants exactly three distinct Allies, once", () => {
  const s = setup(),
    p = s.players[0];
  for (const i of [0, 2, 3, 4]) p.field[i] = unit(42, "a" + i);
  const n = pick(use(s), 0, 0, 0, 0, 0, 0);
  expect(legal(n)).not.toContainEqual({ kind: "pick", value: 0 });
  const x = pick(n, 2, 4);
  expect(x.players[0].field.map((u) => u?.bonus)).toEqual([
    5,
    0,
    5,
    0,
    5,
    undefined,
  ]);
  expect(x.players[0].soul).toHaveLength(3);
  expect(act(x)).toBeUndefined();
});
it("Blazing Flare supports the Vent 5 path, rewards actual retirements and protects Promise Daughter", () => {
  const s = setup(2005),
    q = s.players[1];
  q.field[0] = unit(42);
  q.field[2] = unit(21);
  q.field[5] = unit(6011);
  q.hand.push(card(21), card(42), card(43));
  const n = pick(use(s), 5, 0, 0, 0, 0, 0);
  expect(legal(n)).not.toContainEqual({ kind: "pick", value: 5 });
  const x = pick(n, 2, 0);
  expect(x.players[0].field[1]?.bonus).toBe(10);
  expect(x.players[1].drop).toHaveLength(2);
  expect(x.players[0].soul).toHaveLength(3);
  expect(act(x)).toBeUndefined();
});
it("Queen of Heart boosts King of Sword once and on hit stands a different Ally", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(30);
  p.field[3] = unit(31);
  p.field[2] = unit(29);
  p.field[2]!.rest = true;
  const expected = offense(s, 0, true, 1);
  const n = attack(s, 0, 1, true);
  expect(offense(n, 0, true, 1)).toBe(expected);
  const hit = apply(n, { kind: "pass" });
  const x = pick(hit, 0, 2);
  expect(x.players[0].field[2]?.rest).toBe(false);
  expect(x.players[0].damage[0].up).toBe(false);
});
it("an affordable Marron draw is optional and placement bonus is once per turn", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(42);
  p.hand = [card(21, "x"), card(21, "y")];
  const n = apply(s, { kind: "deploy", id: "x", slot: 3 });
  expect(n.players[0].field[0]?.bonus).toBe(3);
  const x = apply(apply(n, { kind: "skip" }), {
    kind: "deploy",
    id: "y",
    slot: 3,
  });
  expect(x.players[0].field[0]?.bonus).toBe(3);
  expect(x.steps).toHaveLength(0);
  expect(x.players[0].damage.every((c) => c.up)).toBe(true);
});
it("one card cannot pay Dancing Cutlass' bind cost twice", () => {
  const s = setup(),
    p = s.players[0];
  p.drop = [card(2025, "x")];
  expect(act(s, -2, 0)).toBeUndefined();
  p.drop.push(card(2025, "y"), card(2025, "z"));
  const n = pick(use(s, -2, 0), 1, 2);
  expect(n.players[0].bound.map((c) => c.id)).toEqual(["y"]);
  expect(n.players[0].field[2]).toMatchObject({ rest: true, id: "x" });
  expect(act(apply(n, { kind: "skip" }), -2, 0)).toBeUndefined();
});

it("Voidmaster checks hand size on declaration and lets only the defender choose the discard", () => {
  const s = setup(35),
    [p, q] = s.players;
  q.hand.push(card(21, "second"));
  const a = attack(s, 1);
  expect(a.attack?.attackBonus).toBe(5);
  const b = pick(a, 0);
  expect(b.steps[0]).toMatchObject({
    kind: "effect",
    seat: 1,
    mode: "discard",
  });
  const done = pick(b, 1);
  expect(done.players[1].drop.at(-1)?.id).toBe("second");
  expect(done.players[0].hand).toEqual(p.hand);
  expect(done.attack?.attackBonus).toBe(5);
});
it("Deathrex spends one Ally on declaration and Shieldon is called from Drop only after payment", () => {
  const s = setup(33),
    [p, q] = s.players;
  p.field[0] = unit(34);
  p.drop.push(card(67));
  q.field[2] = unit(21);
  const a = attack(s, 1),
    x = pick(a, 0, 2);
  expect(x.players[0].drop.map((c) => c.key)).toEqual([67, 34]);
  expect(x.players[0].field[1]?.bonus).toBe(5);
  expect(x.players[1].drop.at(-1)?.key).toBe(21);
  expect(x.attack?.attackBonus).toBe(5);
  const b = pick(x, 0, 0, 67, 0);
  expect(b.players[0].field[0]).toMatchObject({ key: 67, bonus: 3 });
  expect(b.players[0].damage.filter((d) => d.up)).toHaveLength(4);
});
it("Unite Attacker reserves the top five without duplicates and calls to separate open circles", () => {
  const s = setup(2021),
    p = s.players[0];
  p.field[2] = unit(60, "existing");
  p.deck.push(
    card(60, "a"),
    card(60, "b"),
    card(60, "c"),
    card(60, "d"),
    card(60, "e"),
  );
  const a = pick(use(s), 0, 0, 0, 0, 0, 0, 0, 0, 0);
  expect(legal(a)).not.toContainEqual({ kind: "pick", value: 2 });
  expect(legal(a)).not.toContainEqual({ kind: "pick", value: 0 });
  const x = pick(a, 3, 0, 4, 0);
  expect([0, 3, 4].map((i) => x.players[0].field[i]?.id)).toEqual([
    "e",
    "d",
    "c",
  ]);
  expect(x.players[0].field[0]?.bonus).toBe(5);
  expect(x.players[0].deck.slice(0, 2).map((c) => c.id)).toEqual(["a", "b"]);
  expect(x.steps).toHaveLength(0);
});
it("Basskirk can finish the three-call path early and Knight Spirit returns to the bottom", () => {
  const s = setup(2011),
    p = s.players[0];
  p.drop.push(card(2052, "knight"), card(60, "x"));
  const a = pick(use(s), 3, 0, 1, 2, 0, 0, 0, 0, 0, 0, 2052, 2);
  const x = apply(a, { kind: "skip" });
  expect(x.players[0].field[2]).toMatchObject({ id: "knight", bonus: 5 });
  expect(x.players[0].drop.some((c) => c.id === "x")).toBe(true);
  const end = apply(apply(x, { kind: "battle" }), { kind: "end" });
  expect(end.players[0].deck[0]?.id).toBe("knight");
  expect(end.players[0].field[2]).toBeNull();
});
it("Seifried grants the checked unit Power on collection and triggers on-place abilities", () => {
  const s = setup(2009),
    p = s.players[0];
  p.deck.push(card(2001, "checked"));
  const a = apply(apply(attack(s, 1), { kind: "pass" }), { kind: "reveal" });
  const x = apply(pick(a, 0), { kind: "collect" });
  expect(x.players[0].field[0]).toMatchObject({ id: "checked", bonus: 10 });
  expect(x.players[0].hand.some((c) => c.id === "checked")).toBe(false);
  expect(x.attack?.drive).toBe(1);
});
it("Mr. Invincible restores the field on a paid hit, consumes six Soul and never doubles a once-per-turn effect", () => {
  const s = setup(28),
    p = s.players[0];
  p.field[0] = unit(2040);
  p.field[0]!.rest = true;
  p.field[3] = unit(63);
  p.field[3]!.rest = true;
  let n = apply(attack(s, 1), { kind: "pass" });
  for (let i = 0; i < 2; i++)
    n = apply(apply(n, { kind: "reveal" }), { kind: "collect" });
  const x = pick(n, 0, 1, 2, 0, 0, 0, 0, 0, 0);
  expect(x.players[0].field[1]).toMatchObject({
    singleDrive: true,
    rest: false,
  });
  expect(x.players[0].field[0]).toMatchObject({ rest: false, bonus: 8 });
  expect(x.players[0].soul).toHaveLength(2);
  expect(x.players[0].damage.filter((c) => c.up)).toHaveLength(2);
});
it("Phantom Black requires actual discard to lock intercept and add battle-only Power", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(30);
  p.field[3] = unit(2077);
  q.field[2] = unit(21);
  const a = attack(s, 0, 1, true);
  const no = apply(a, { kind: "skip" }),
    yes = pick(a, 0);
  expect(legal(no)).toContainEqual({ kind: "intercept", slot: 2 });
  expect(legal(yes)).not.toContainEqual({ kind: "intercept", slot: 2 });
  expect(offense(yes, 0, true, 1) - offense(no, 0, true, 1)).toBe(5);
  expect(yes.players[0].hand).toHaveLength(0);
});
it("Black Panther can move itself into Soul on a blocked attack", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(2022);
  q.hand = [card(32, "g1"), card(32, "g2")];
  const a = pick(attack(s), 0, 10);
  expect(a.attack?.attackBonus).toBe(10);
  const n = apply(
    apply(apply(a, { kind: "guard", id: "g1" }), { kind: "guard", id: "g2" }),
    { kind: "pass" },
  );
  expect(n.players[0].field[0]).toBeNull();
  expect(n.players[0].soul.at(-1)?.key).toBe(2022);
  expect(n.battles?.at(-1)?.outcome).toBe("Blocked");
});

it.each([false, true])(
  "offers every approved early ACT from its printed zone and resolves each with reproducible choices, personaSet=%s",
  (personaSet) => {
    for (const c of Object.values(cards).filter(
      (c) => c.key >= 28 && c.key <= 2080,
    )) {
      const printed = (
        personaSet ? c.preSupportSkills : c.prePersonaSkills
      ).find(
        (a) => a.timing === "ACT" && "effect" in a && a.effect === "approved",
      );
      if (!printed) continue;
      const slot =
        printed.zone === "Drop"
          ? -2
          : printed.zone === "Hand"
            ? -1
            : printed.zone === "Persona"
              ? 1
              : 0;
      const s = setup(slot === 1 ? c.key : c.key === 2061 ? 2031 : 21),
        [p, q] = s.players;
      p.personaSet = q.personaSet = personaSet;
      const tag = "ACT " + c.key + " " + c.name;
      p.damage[4].up = false;
      p.field[2] = unit(60);
      p.field[2].approvedData = { origin: "drop", stood: true };
      p.field[3] = unit(48);
      p.field[4] = unit(2050);
      p.field[5] = unit(2052);
      q.field[3] = unit(46);
      q.field[0] = unit(21);
      p.deck.push(card(2004), card(2005), card(34));
      if (slot === 0) p.field[0] = unit(c.key, "source");
      if (c.key === 2031) {
        p.field[4] = unit(2061);
        p.field[5] = unit(2064);
      }
      if (slot === -2)
        p.drop.push(card(c.key, "source"), card(c.key, "second"));
      if (slot === -1) p.hand.unshift(card(c.key, "source"));
      const m = act(s, slot, slot < 0 ? 0 : -1);
      expect(m, tag).toBeDefined();
      let n = apply(s, m!);
      for (let j = 0; j < 32 && n.steps.length; j++) {
        const move = legal(n)[0];
        expect(move, tag).toBeDefined();
        const x = apply(n, move);
        expect(apply(n, move), tag).toEqual(x);
        n = x;
      }
      expect(n.steps, tag).toHaveLength(0);
    }
  },
);
it("Akane searches by the selected cost, including later hounds and excluding the other nation", () => {
  const s = setup(),
    p = s.players[0];
  p.deck = [card(57), card(2040), card(2030), card(4081), card(42)];
  p.hand.push(card(2029));
  const n = apply(s, { kind: "deploy", id: "2029", slot: 0 });
  const path = pick(n, 2, 0, 1);
  expect(
    legal(path).flatMap((m) => (m.kind === "pick" ? [m.value] : [])),
  ).toEqual([57, 2030, 4081]);
  const cheaper = pick(n, 1, 0);
  expect(legal(cheaper)).toEqual([
    { kind: "pick", value: 2030 },
    { kind: "skip" },
  ]);
  expect(pick(cheaper, 2030, 3).players[0].field[3]).toMatchObject({
    bonus: 3,
    key: 2030,
  });
});

it.each([
  [2037, 7035],
  [7035, 2037],
])("Caravel by-name limits survive a second print %i / %i", (a, b) => {
  const s = setup(),
    p = s.players[0];
  p.hand = [card(a, "first"), card(b, "second")];
  const n = pick(apply(s, { kind: "deploy", id: "first", slot: 0 }), 0);
  const x = apply(n, { kind: "deploy", id: "second", slot: 2 });
  expect(x.players[0].soul).toHaveLength(7);
  expect(x.steps).toHaveLength(0);
});
it("Akane tests each playable print and keeps both Garmore routes separate", () => {
  const s = setup(4020),
    p = s.players[0];
  Object.assign(p, {
    personaSet: true,
    supportSet: true,
    chainSet: true,
    eligibilitySet: true,
  });
  p.deck = Object.values(cards).map((c) => card(c.key, "D" + c.key));
  p.deck.push(card(3036, "second"));
  p.hand.push(card(2029));
  const call = () => apply(s, { kind: "deploy", id: "2029", slot: 0 });
  const choices = (state: State) =>
    legal(state).flatMap((m) => (m.kind === "pick" ? [m.value] : []));
  const regular = pick(call(), 2, 0, 1);
  const expected = Object.values(cards)
    .filter(
      (c) =>
        c.playable &&
        c.race === "High Beast" &&
        c.nation === "Keter Sanctuary" &&
        !c.gUnit &&
        c.mechanic !== "order",
    )
    .map((c) => c.key);
  expect(expected).toHaveLength(24);
  expect(choices(regular)).toEqual(expected);
  expect(choices(pick(call(), 1, 0))).toEqual([2030, 4081, 4082]);
  const toy = pick(regular, 3036, 3);
  expect(toy.players[0].field[3]?.key).toBe(3036);
  expect(toy.players[0].deck.filter((c) => c.key === 3036)).toHaveLength(1);
  Object.assign(p, { eligibilitySet: false });
  expect(choices(pick(call(), 2, 0, 1))).toHaveLength(12);
});
