import { it, expect } from "vitest";
import { apply, legal, ready, start, type State } from "./game";
import { project } from "../server/projection";
import { policy } from "./ai";
import { ride } from "./game";
import { teams } from "./cards";
import { compareBattle, power } from "./battle";
import { beginRun, reconstruct, record } from "./records";
import { builtins } from "./workshop";

const card = (key: number, id = String(key)) => ({ key, id });
const unit = (key: number, id?: string) => ready(card(key, id));
function setup(key: number) {
  const s = start(teams[0], 21, 0);
  s.turn = 7;
  s.active = 0;
  s.phase = "main";
  for (const [side, p] of s.players.entries()) {
    p.roundTwo = true;
    p.field = [
      null,
      unit(side ? 21 : key, "persona" + side),
      null,
      null,
      null,
      null,
    ];
    p.hand = [card(21, "h0" + side), card(42, "h1" + side)];
    p.deck = Array.from({ length: 20 }, (_, i) =>
      card(42, "c" + side + "-" + i),
    );
    p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
    p.soul = p.deck.splice(0, 8);
  }
  s.players[1].field[0] = unit(42, "victim");
  return s;
}
function skill(s: State, effect: string) {
  const m = legal(s).find((m) => m.kind === "skill" && m.effect === effect);
  expect(m, effect).toBeDefined();
  return apply(s, m!);
}
function pick(s: State, ...values: number[]) {
  for (const value of values) s = apply(s, { kind: "pick", value });
  return s;
}
function deploy(s: State, key: number, slot = 0) {
  s.players[0].hand.push(card(key, "new"));
  return apply(s, { kind: "deploy", id: "new", slot });
}
function attack(s: State, from = 0, to = 0, boost = false) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to, boost });
}
const skip = (s: State) => apply(s, { kind: "skip" });
const pass = (s: State) => apply(s, { kind: "pass" });
const up = (s: State) => s.players[0].damage.filter((c) => c.up).length;
const has = (s: State, effect: string) =>
  legal(s).some((m) => m.kind === "skill" && m.effect === effect);
it("Alfred alternatives share one per-copy use, restrict the name and grant only on the cheaper Persona route", () => {
  const s = setup(1);
  s.players[0].deck.push(card(2));
  const n = skill(s, "bladeCall");
  expect(up(n)).toBe(4);
  expect(legal(n)).toEqual([{ kind: "pick", value: 2 }, { kind: "skip" }]);
  const landed = pick(n, 2, 0);
  expect(landed.players[0].field[0]?.bonus).toBe(3);
  const done = skip(landed);
  expect(has(done, "recruit") || has(done, "bladeCall")).toBe(false);
  const normal = pick(skill(s, "recruit"), 2, 0);
  expect(up(normal)).toBe(3);
  expect(normal.players[0].field[0]?.bonus).toBe(0);
  s.players[0].field[1] = unit(9);
  s.players[0].field[0] = unit(1);
  expect(has(s, "bladeCall")).toBe(false);
  expect(has(s, "recruit")).toBe(true);
});
it("Overlord pays Vent for Power, then Flip and two separate discards on hit before standing", () => {
  const s = setup(4);
  s.players[0].field[0] = unit(4);
  s.players[0].field[1] = unit(13);
  const n = pick(skill(s, "ignite"), 0);
  expect(up(n)).toBe(5);
  expect(n.players[0].soul.length).toBe(7);
  expect(has(n, "ignite")).toBe(false);
  const hit = pass(attack(n));
  expect(skip(hit).players[0].field[0]?.rest).toBe(true);
  const done = pick(hit, 0, 1, 0, 0);
  expect(up(done)).toBe(3);
  expect(done.players[0].hand).toHaveLength(0);
  expect(done.players[0].field[0]).toMatchObject({
    rest: false,
    singleDrive: true,
    bonus: 5,
  });
  expect(pass(attack(done, 0, 1)).steps).toEqual([]);
  s.players[0].soul = [];
  expect(has(s, "ignite")).toBe(false);
});
it("original recordings keep the old costs and new runs opt into reviewed skills", () => {
  const run = beginRun(builtins[0], builtins[1], 0, 1);
  expect(reconstruct(run).players.every((p) => p.roundTwo)).toBe(true);
  delete run.setup.roundTwo;
  expect(reconstruct(run).players.some((p) => p.roundTwo)).toBe(false);
  const old = setup(1);
  delete old.players[0].roundTwo;
  expect(up(skill(old, "recruit"))).toBe(2);
  expect(has(old, "bladeCall")).toBe(false);
});

it("Blade on either circle uses one alternative and checks the live Ally count for Critical", () => {
  const s = setup(1);
  const place = deploy(s, 2);
  expect(up(skip(place))).toBe(5);
  expect(() => pick(place, 4)).toThrow();
  for (const paid of [pick(place, 1, 0, 0), pick(place, 2, 0, 1)]) {
    expect(() => pick(paid, 1)).toThrow();
    expect(pick(paid, 0).players[1].field[0]).toBeNull();
  }
  expect(pick(place, 1, 0, 0).players[0].soul.length).toBe(7);
  expect(up(pick(place, 2, 0, 1))).toBe(3);
  const b = setup(2);
  for (const i of [0, 2, 3, 4]) b.players[0].field[i] = unit(42, "ally" + i);
  expect(compareBattle(attack(b, 1)).critical).toBe(2);
  b.players[0].field[4] = null;
  expect(compareBattle(attack(b, 1)).critical).toBe(1);
});
it.each([3, 16, 27, 7])(
  "starter %s lets its owner call or resolve its own alternative",
  (key) => {
    const s = setup(key);
    ride(s, s.players[0], card(key === 7 ? 21 : key === 16 ? 48 : 42));
    expect(pick(s, 3).players[0].field[3]?.key).toBe(key);
    const kept = skip(s);
    expect(kept.players[0].hand).toHaveLength(key === 7 ? 2 : 3);
    expect(kept.players[0].soul.at(-1)?.key).toBe(key);
  },
);
it("Barcgal is once per physical copy after standing and scout finds only named units", () => {
  const s = setup(1),
    p = s.players[0];
  p.field[3] = unit(3);
  p.deck.push(card(12), card(46));
  const n = skill(s, "scout");
  expect(legal(n)).toEqual([
    { kind: "pick", value: 12 },
    { kind: "pick", value: 46 },
    { kind: "skip" },
  ]);
  const done = skip(n);
  done.players[0].field[3]!.rest = false;
  expect(has(done, "scout")).toBe(false);
  done.players[0].field[4] = unit(3, "other");
  expect(has(done, "scout")).toBe(true);
});
it("Aleph requires the exact trio for an optional refund, adds a third drive, shares its Power for one battle", () => {
  const s = setup(5),
    p = s.players[0];
  p.field[0] = unit(48);
  expect(skill(s, "fury").steps).toHaveLength(0);
  p.soul.push(card(14), card(48), card(24));
  const n = skill(s, "fury");
  expect(up(skip(n))).toBe(2);
  expect(() => pick(n, 0)).toThrow();
  const done = pick(n, 8, 8, 8, 0, 1, 2);
  expect(up(done)).toBe(5);
  expect(has(done, "fury")).toBe(false);
  const boss = attack(done, 1);
  expect(boss.attack?.drive).toBe(3);
  expect(compareBattle(boss).critical).toBe(2);
  const ally = attack(done);
  expect(compareBattle(skip(ally)).attack).toBe(8);
  const match = pick(ally, 1);
  expect(compareBattle(match).attack).toBe(16);
  expect(power(pass(match), 0, 0)).toBe(8);
});
it("Amaterasu inspects after Essence, Wiseman grants once, Cocoa grants only when bottomed", () => {
  const s = setup(6),
    p = s.players[0];
  p.field[2] = unit(26);
  p.deck.push(card(3, "under"), card(11, "top"), card(1, "essence"));
  const n = skill(s, "insight");
  expect(n.players[0].soul.at(-1)?.id).toBe("essence");
  const done = pick(n, 1);
  expect(done.players[0].hand.at(-1)?.id).toBe("under");
  expect(done.players[0].deck[0].id).toBe("top");
  expect(done.players[0].field[1]?.bonus).toBe(3);
  expect(has(done, "insight")).toBe(false);
  const cocoa = deploy(done, 7);
  expect(pick(cocoa, 0).steps).toHaveLength(0);
  const buff = pick(cocoa, 1);
  expect(() => pick(buff, 3)).toThrow();
  const last = pick(buff, 1);
  expect(last.players[0].field[1]?.bonus).toBe(6);
  expect(last.players[0].field[2]?.bonus).toBe(3);
  const expired = apply(apply(last, { kind: "battle" }), { kind: "end" });
  expect(expired.players[0].field[1]?.bonus).toBe(0);
});
it.each([21, 25])(
  "Asura on drive of %s distinguishes free Stand and paid Stand plus Power",
  (key) => {
    const s = setup(8);
    s.players[0].field[0] = { ...unit(30), rest: true };
    s.players[0].deck.push(card(key));
    const check = apply(pass(attack(s, 1)), { kind: "reveal" });
    if (key === 25) expect(skip(check).players[0].field[0]?.rest).toBe(true);
    const stand = key === 25 ? pick(check, 0) : check;
    expect(() => pick(stand, 1)).toThrow();
    const done = pick(stand, 0);
    expect(up(done)).toBe(key === 25 ? 4 : 5);
    expect(done.players[0].field[0]).toMatchObject({
      rest: false,
      bonus: key === 25 ? 5 : 0,
    });
  },
);
it.each([9, 13])(
  "main phase starts with Essence 1 and +5,000 for %s",
  (key) => {
    const s = setup(key);
    s.phase = "ride";
    const n = apply(s, { kind: "main" });
    expect(n.players[0].field[1]?.bonus).toBe(5);
    expect(n.players[0].soul.length).toBe(9);
  },
);
it("Lohengrin offers both cost levels and does not retire the original target twice", () => {
  const s = setup(1);
  s.players[0].field[0] = unit(9);
  s.players[1].field[3] = unit(42);
  s.players[1].field[4] = unit(21);
  const hit = pass(attack(s));
  expect(up(skip(hit))).toBe(5);
  const single = pick(hit, 1, 0, 1, 0, 0, 0, 0);
  expect(() => pick(single, 0)).toThrow();
  const one = pick(single, 3);
  expect(one.players[1].field[4]?.key).toBe(21);
  expect(up(one)).toBe(3);
  const all = pick(hit, 2, 0, 1, 2, 3, 0, 0, 0, 0, 0, 0, 0, 0);
  expect(all.players[1].field.filter(Boolean)).toHaveLength(1);
  expect(up(all)).toBe(1);
  expect(all.players[0].soul).toHaveLength(0);
});
it("Gancelot powers every Blade, Critical requires a Blade in Soul", () => {
  const s = setup(10);
  s.players[0].field[0] = unit(2);
  s.players[0].field[2] = unit(2, "second");
  const n = skill(s, "focus");
  expect(n.players[0].field.slice(0, 3).map((u) => u?.bonus)).toEqual([
    5, 5, 5,
  ]);
  expect(n.players[0].field[1]?.critical).toBe(1);
  expect(has(n, "focus")).toBe(false);
  s.players[0].soul.push(card(2, "soul"));
  expect(skill(s, "focus").players[0].field[1]?.critical).toBe(2);
});
it("Llew moves only the activating copy then rides the exact Blade as Stand", () => {
  const s = setup(42),
    p = s.players[0];
  p.field[0] = unit(12);
  p.field[2] = unit(12, "other");
  p.field[3] = unit(3);
  p.field[4] = unit(46);
  p.deck.push(card(2));
  const paid = skill(s, "ascend");
  expect(paid.players[0].field[0]).toBeNull();
  expect(() => pick(paid, 2)).toThrow();
  const n = pick(paid, 3, 4, 2);
  expect(n.players[0].field[2]?.id).toBe("other");
  expect(n.players[0].field[1]).toMatchObject({
    key: 2,
    rest: false,
    bonus: 3,
  });
});
it("Vortex gains Power per retired Ally, optional additional payment only at five damage", () => {
  const s = setup(13);
  s.players[1].field[2] = unit(9);
  s.players[1].field[3] = unit(10);
  const n = pick(skill(s, "vortex"), 0, 0, 0);
  expect(skip(n).players[0].field[1]?.bonus).toBe(5);
  const extra = pick(n, 0, 0, 0, 0);
  expect(() => pick(extra, 0)).toThrow();
  expect(pick(extra, 2, 3).players[0].field[1]?.bonus).toBe(15);
  expect(skip(pick(extra, 2)).players[0].field[1]?.bonus).toBe(10);
  s.players[0].damage.pop();
  expect(pick(skill(s, "vortex"), 0, 0, 0).steps).toHaveLength(0);
  s.players[0].soul = [];
  expect(has(s, "vortex")).toBe(false);
});
it.each([14, 24])("%s may draw from Ally only by moving itself", (key) => {
  const s = setup(key);
  expect(has(s, "supply")).toBe(false);
  s.players[0].field[3] = unit(key);
  const n = skill(s, "supply");
  expect(n.players[0].field[3]).toBeNull();
  expect(n.players[0].soul.at(-1)?.key).toBe(key);
  expect(n.players[0].hand.length).toBe(3);
});
it("Libra waits until battle end and discards only on boosted Persona miss", () => {
  const s = setup(6);
  s.players[0].field[0] = unit(17);
  s.players[0].field[3] = unit(7);
  expect(pass(attack(s, 0, 1)).steps).toHaveLength(0);
  const hit = pick(pass(attack(s)), 0);
  expect(hit.players[0].hand).toHaveLength(3);
  const a = attack(s, 0, 1, true);
  const m = pass(
    apply(apply(a, { kind: "guard", id: "h01" }), { kind: "guard", id: "h11" }),
  );
  expect(up(skip(m))).toBe(5);
  const paid = pick(m, 0);
  expect(paid.players[0].hand).toHaveLength(3);
  expect(pick(paid, 2).players[0].hand).toHaveLength(2);
});
it("Mocha checks three distinct names for live Power and shield, resolves the top two privately", () => {
  const s = setup(18);
  s.players[0].field[0] = unit(7);
  s.players[0].field[2] = unit(7, "other");
  expect(power(s, 0, 1)).toBe(8);
  s.players[0].field[2] = unit(19);
  expect(power(s, 0, 1)).toBe(13);
  s.players[0].deck.push(card(10, "low"), card(11, "high"));
  ride(s, s.players[0], card(6));
  const paid = pick(s, 0);
  expect(legal(paid)).toHaveLength(2);
  const n = pick(paid, 1);
  expect(n.players[0].hand.at(-1)?.id).toBe("low");
  expect(n.players[0].deck[0].id).toBe("high");
  const g = setup(1);
  g.players[1].field[0] = unit(7);
  g.players[1].field[2] = unit(19);
  g.players[1].hand.push(card(18));
  const guard = apply(attack(g, 1, 1), { kind: "guard", id: "18" });
  expect(compareBattle(guard).shield).toBe(10);
});
it("Juggernaut grants placement Power and leaves only after paying Vent", () => {
  const s = deploy(setup(1), 20);
  expect(power(s, 0, 0)).toBe(16);
  const a = attack(s);
  expect(compareBattle(pick(a, 0)).attack).toBe(21);
  expect(pass(pick(a, 0)).players[0].field[0]).toBeNull();
  expect(pass(skip(a)).players[0].field[0]?.id).toBe("new");
});
it("Gallatin boosted only and Tejas back-row attack only, both expire", () => {
  const s = setup(1);
  s.players[0].field[0] = unit(21);
  s.players[0].field[3] = unit(42);
  expect(power(attack(s, 0, 0, true), 0, 0)).toBe(13);
  expect(power(attack(s), 0, 0)).toBe(10);
  s.players[0].field[0] = unit(23);
  s.players[1].field[3] = unit(42);
  expect(power(attack(s, 0, 3), 0, 0)).toBe(11);
  expect(power(pass(attack(s, 0, 3)), 0, 0)).toBe(8);
});
it("Nehalem pays once and retires only the rear of its own column", () => {
  const s = setup(4);
  s.players[1].field[4] = unit(42);
  expect(deploy(s, 22).steps).toHaveLength(0);
  s.players[1].field[3] = unit(42, "rear");
  const n = deploy(s, 22);
  expect(skip(n).players[1].field[3]?.id).toBe("rear");
  const used = pick(n, 0);
  expect(up(used)).toBe(4);
  expect(used.players[1].field[3]).toBeNull();
  expect(used.players[1].field[4]?.key).toBe(42);
});
it.each([0, 1])(
  "Apollon slot %s draws the paid count without returning any",
  (slot) => {
    const s = setup(25);
    s.players[0].field[0] = unit(25);
    s.players[0].field[1]!.noDrive = true;
    const n = pass(attack(s, slot));
    const done = slot === 1 ? pick(n, 0, 1) : pick(n, 0);
    expect(done.players[0].hand.length).toBe(3 + slot);
    expect(up(done)).toBe(4 - slot);
    expect(done.steps).toHaveLength(0);
  },
);
it("AI completes the placement decisions without illegal moves", () => {
  for (const key of [1, 2, 4, 5, 6, 7, 9, 10, 13, 14, 17, 20, 22, 24, 25]) {
    let s = setup(1);
    s.players[1].field[3] = unit(42);
    s = deploy(s, key);
    for (let j = 0; j < 12 && s.steps.length; j++) {
      const move = policy(s, 1, key);
      expect(legal(s)).toContainEqual(move);
      s = apply(s, move);
    }
    expect(s.steps).toHaveLength(0);
  }
});

it("Mocha exposes exactly two card faces only to the inspector and preserves public copies", () => {
  const s = setup(18);
  s.players[0].deck.push(
    card(15, "secret-tail"),
    card(1, "secret-lower"),
    card(13, "secret-upper"),
  );
  ride(s, s.players[0], card(6));
  const n = pick(s, 0);
  const mine = project(n, 0),
    theirs = project(n, 1);
  expect(mine.state.players[0].deck.slice(-3).map((c) => c.key)).toEqual([
    0, 1, 13,
  ]);
  expect(theirs.state.players[1].deck.every((c) => c.key === 0)).toBe(true);
  expect(theirs.moves).toEqual([]);
  expect(JSON.stringify([mine, theirs])).not.toContain("secret-");
  expect(pick(n, 1).players[0].hand.at(-1)?.key).toBe(1);
});
it("reconstructs the same committed choices from either persisted setup generation", () => {
  for (const roundTwo of [false, true]) {
    const run = beginRun(builtins[0], builtins[1], 0, 7);
    run.setup.roundTwo = roundTwo;
    let s = reconstruct(run);
    for (let j = 0; j < 80 && s.phase !== "over"; j++) {
      const move = policy(s, 1);
      record(run, s, move);
      s = apply(s, move);
    }
    expect(reconstruct(run)).toEqual(s);
  }
});
