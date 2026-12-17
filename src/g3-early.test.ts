import { expect, it } from "vitest";
import { apply, legal, ready, start, type State } from "./game";
import { teams } from "./cards";
import { hook } from "./approved-early";
const card = (key: number, id = String(key)) => ({ id, key });
const unit = (key: number, id?: string) => ready(card(key, id));
function setup(key: number) {
  const s = start(teams[0], 11, 0);
  s.turn = 7;
  s.phase = "main";
  s.active = 0;
  for (const [i, p] of s.players.entries()) {
    p.approvedSet = p.roundTwo = p.personaSet = true;
    p.field = [null, unit(i ? 21 : key, "p" + i), null, null, null, null];
    p.deck = Array.from({ length: 30 }, (_, j) => card(21, "d" + i + "-" + j));
    p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
    p.soul = p.deck.splice(0, 8);
    p.drop = [];
    p.hand = [card(21, "h" + i)];
  }
  return s;
}
function use(s: State) {
  const m = legal(s).find(
    (m) => m.kind === "skill" && m.slot === 1 && m.effect === "approved",
  );
  expect(m).toBeDefined();
  return apply(s, m!);
}
function pick(s: State, ...values: number[]) {
  for (const value of values) {
    const move = legal(s).find((m) => m.kind === "pick" && m.value === value);
    expect(
      move,
      "pick " + value + " in " + JSON.stringify(s.steps[0]),
    ).toBeDefined();
    s = apply(s, move!);
  }
  return s;
}
function attack(s: State) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from: 1, to: 1, boost: false });
}
const hookAt = (s: State, kind: string, i = 1) =>
  hook(s, kind, 0, i, s.players[0].field[i]!);
it("028 optional second Essence needs four damage", () => {
  const s = setup(28);
  s.players[0].damage[0].up = false;
  hookAt(s, "main");
  const p = pick(s, 0, 1).players[0];
  expect(p.soul).toHaveLength(10);
  expect(p.damage[0].up).toBe(true);
});
it("033 Deathrex only refunds when the spent Ally attacked and an enemy was retired", () => {
  const s = setup(33),
    [p, q] = s.players;
  p.field[0] = unit(21);
  p.field[0].rest = true;
  p.field[0].approvedData = { attacked: true };
  p.damage[0].up = false;
  q.field[2] = unit(21, "foe");
  const a = pick(attack(s), 0);
  expect(legal(a)).toContainEqual({ kind: "skip" });
  const n = pick(a, 2, 0);
  expect(n.players[0].damage[0].up).toBe(true);
  expect(n.players[1].drop[0].id).toBe("foe");
  expect(apply(a, { kind: "skip" }).players[0].damage[0].up).toBe(false);
});
it("035 Voidmaster compares after payment and offers all three branches", () => {
  const s = setup(35);
  const t = pick(attack(s), 0, 0);
  expect(t.players[0].hand).toHaveLength(2);
  s.players[0].hand.push(card(21, "x"));
  const a = pick(attack(s), 0);
  expect(a.attack?.approvedData?.critical).toBe(1);
  expect(a.attack?.attackBonus).toBe(5);
  s.players[0].hand = [];
  const b = pick(attack(s), 0, 0);
  expect(b.players[1].drop[0].id).toBe("h1");
  expect(b.attack?.attackBonus).toBe(5);
});
it("033 Deathrex distinguishes an attacking Ally from a Rested booster", () => {
  const s = setup(33),
    [p, q] = s.players;
  p.damage[0].up = false;
  p.field[0] = unit(21);
  p.field[3] = unit(42);
  q.field[0] = unit(28);
  q.field[2] = unit(21, "other");
  s.phase = "battle";
  const battle = apply(s, { kind: "strike", from: 0, to: 0, boost: true });
  const n = apply(battle, { kind: "pass" });
  expect(n.phase).toBe("battle");
  const a = attack(n);
  expect(pick(a, 0, 2).steps[0]).toMatchObject({ mode: "counter" });
  expect(pick(a, 3, 2).steps).toHaveLength(0);
});
it("036 Demon Eater replaces old on-hit with main ACT", () => {
  const s = setup(36);
  s.players[1].field[3] = unit(28);
  const n = pick(use(s), 0, 0, 0, 0, 3);
  expect(n.players[1].soul.at(-1)?.key).toBe(28);
  expect(n.players[0].soul).toHaveLength(8);
  expect(n.players[0].field[1]).toMatchObject({ bonus: 9, critical: 2 });
});
it("037 Frank mills once per name for an Ally", () => {
  const s = setup(28),
    p = s.players[0];
  p.field[0] = unit(37);
  p.field[2] = unit(21);
  hookAt(s, "placement", 0);
  const n = pick(s, 1, 2);
  expect(n.players[0].drop).toHaveLength(1);
  expect(n.players[0].field[2]?.bonus).toBe(3);
  n.players[0].field[3] = unit(37, "copy");
  hookAt(n, "placement", 3);
  expect(n.steps).toHaveLength(0);
});
it("2069 Dinochaos sacrifices a Rested Ally for a different unit", () => {
  const s = setup(28),
    p = s.players[0];
  p.field[0] = unit(2069);
  p.field[2] = unit(21);
  p.field[2].rest = true;
  hookAt(s, "placement", 0);
  const n = pick(s, 2, 1);
  expect(n.players[0].field[2]).toBeNull();
  expect(n.players[0].field[1]?.bonus).toBe(3);
});
it("2002 Spirit Exceed mills up to three then can call each Spirit once", () => {
  const s = setup(2002),
    p = s.players[0];
  p.soul[0] = card(2052);
  p.deck.push(card(2050));
  p.field[0] = unit(21);
  p.field[0].rest = true;
  hookAt(s, "placement");
  const n = pick(s, 3, 0);
  expect(n.players[0].drop).toHaveLength(4);
  const a = pick(attack(n), 0, 0, 2050, 0, 2052, 2);
  expect(a.players[0].field[0]?.key).toBe(2050);
  expect(a.players[0].field[2]?.key).toBe(2052);
  expect(a.attack?.attackBonus).toBe(10);
});
it("2004 Soul Saver's small path requires same column and large path rewards three columns", () => {
  const s = setup(2004);
  for (const i of [0, 2, 3, 4]) s.players[0].field[i] = unit(21, "u" + i);
  const a = pick(use(s), 3, 0, 0, 0, 0);
  expect(legal(a)).not.toContainEqual({ kind: "pick", value: 2 });
  expect(pick(a, 3).players[0].field[3]?.bonus).toBe(5);
  const b = pick(use(s), 5, 0, 0, 0, 0, 0, 0, 2, 4);
  expect(b.players[0].field[1]?.critical).toBe(2);
});
it("2005 Flare selects back row or sweeps a column", () => {
  const s = setup(2005),
    q = s.players[1];
  q.field[0] = unit(21);
  q.field[3] = unit(21, "rear");
  const a = pick(use(s), 2, 0, 0, 3);
  expect(a.players[1].field[0]?.bonus).toBe(-5);
  const b = pick(use(s), 5, 0, 0, 0, 0, 0, 0);
  expect(b.players[1].drop).toHaveLength(2);
  expect(b.players[0].field[1]?.extraDrive).toBe(true);
});
it("2006 Blockade counts the remaining grade 2 Allies including on a declined retirement", () => {
  const s = setup(2006),
    q = s.players[1];
  for (const i of [0, 2, 3]) q.field[i] = unit(21, "u" + i);
  const a = pick(use(s), 0);
  expect(apply(a, { kind: "skip" }).players[0].field[1]).toMatchObject({
    bonus: 15,
    critical: 2,
  });
  expect(pick(a, 0).players[0].field[1]).toMatchObject({
    bonus: 10,
    critical: 1,
  });
});
it("2007 CoCo places up to two Soul cards on bottom before the optional draw", () => {
  const s = setup(2007),
    p = s.players[0];
  p.soul = p.soul.slice(0, 3);
  hookAt(s, "placement");
  const n = pick(s, 0, 0, 0, 1);
  expect(n.players[0].hand).toHaveLength(3);
  expect(n.players[0].soul).toHaveLength(1);
  expect(n.players[0].deck.slice(0, 2).map((c) => c.id)).toEqual([
    "d0-6",
    "d0-5",
  ]);
  n.players[0].soul = [];
  hookAt(n, "emptySoul");
  const k = pick(n, 0);
  expect(k.players[0].field[1]?.bonus).toBe(5);
  expect(k.players[0].hand).toHaveLength(3);
});
it("2009 Seifried offers an optional Vent after a successful call, once", () => {
  const s = setup(2009);
  s.players[0].damage[1].up = false;
  hookAt(s, "seifried");
  const n = pick(s, 0, 1);
  expect(n.players[0].damage[1].up).toBe(true);
  expect(n.players[0].drop).toHaveLength(1);
  hookAt(n, "seifried");
  expect(n.steps).toHaveLength(0);
});
it("2007 CoCo fires once from the actual last Soul removal in main phase", () => {
  const s = setup(2007),
    p = s.players[0];
  p.soul = p.soul.slice(0, 1);
  hookAt(s, "placement");
  const a = pick(s, 0);
  expect(a.players[0].soul).toHaveLength(0);
  expect(a.players[0].hand).toHaveLength(2);
  const n = pick(apply(a, { kind: "skip" }), 0);
  expect(n.players[0].field[1]?.bonus).toBe(5);
  expect(n.players[0].hand).toHaveLength(1);
  expect(n.steps).toHaveLength(0);
});
it("2005 retires the column except retirement-immune units, so no extra drive", () => {
  const s = setup(2005),
    q = s.players[1];
  q.field[0] = unit(6011);
  q.hand.push(card(42), card(43), card(50));
  q.field[3] = unit(21);
  const n = pick(use(s), 5, 0, 0, 0, 0, 0, 0);
  expect(n.players[1].field[0]?.key).toBe(6011);
  expect(n.players[1].field[3]).toBeNull();
  expect(n.players[0].field[1]?.extraDrive).toBeFalsy();
});
it("2009 Seifried can call grade 2 and grade 3 while only paying Vent once", () => {
  const s = setup(2009),
    p = s.players[0];
  p.deck.push(card(2001, "sky"), card(21, "grade2"));
  p.damage[1].up = false;
  const a = apply(apply(attack(s), { kind: "pass" }), { kind: "reveal" });
  const b = apply(pick(a, 0), { kind: "collect" });
  expect(b.players[0].field[0]).toMatchObject({ id: "grade2", bonus: 5 });
  const n = apply(pick(b, 0, 1), { kind: "reveal" });
  const x = apply(pick(n, 2), { kind: "collect" });
  expect(x.players[0].field[2]).toMatchObject({ id: "sky", bonus: 10 });
  expect(x.players[0].soul).toHaveLength(7);
  expect(x.steps).toHaveLength(0);
});
it("036 and 2006 respect opposing Ally protection before and after paying", () => {
  const s = setup(36),
    [p, q] = s.players;
  q.field[0] = unit(21);
  q.field[0].approvedData = { mandalaProtected: true };
  expect(legal(s).some((m) => m.kind === "skill" && m.slot === 1)).toBe(false);
  p.field[1] = unit(2006);
  q.field[2] = unit(21, "second");
  const a = pick(use(s), 0);
  expect(legal(a)).not.toContainEqual({ kind: "pick", value: 0 });
  const n = pick(a, 2);
  expect(n.players[0].field[1]?.bonus).toBe(5);
});
it("2011 Basskirk mills before Essence and selects different grades", () => {
  const s = setup(2011);
  hookAt(s, "main");
  const a = pick(s, 2);
  expect(a.players[0].soul).toHaveLength(9);
  a.players[0].drop.push(card(28), card(42));
  const n = pick(use(a), 3, 0, 1, 2, 0, 0, 0, 0, 0, 0, 21, 0);
  expect(legal(n)).not.toContainEqual({ kind: "pick", value: 21 });
  const b = pick(n, 28, 2, 42, 3);
  expect([0, 2, 3].map((i) => b.players[0].field[i]?.bonus)).toEqual([5, 5, 5]);
});
it("2021 Unite Attacker only buffs the larger call, and refunds on three", () => {
  const s = setup(2021);
  s.players[0].damage[1].up = false;
  const a = pick(use(s), 3, 0, 0, 0, 0, 0, 0);
  expect(a.players[0].field[0]?.bonus).toBe(0);
  const b = pick(use(s), 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 3, 0, 1);
  expect(b.players[0].field[3]?.bonus).toBe(5);
  expect(b.players[0].damage[1].up).toBe(true);
});
it.each([0, 1, 2])(
  "Flare gains drive only when both Blades retire, save at %i",
  (save) => {
    const s = setup(2005),
      q = s.players[1];
    q.field[1] = unit(10);
    q.field[0] = unit(2, "front");
    q.field[3] = unit(2, "back");
    let next = pick(use(s), 5, 0, 0, 0, 0, 0, 0);
    for (let i = 0; i < 2; i++)
      next = i === save ? pick(next, 0) : apply(next, { kind: "skip" });
    expect(!!next.players[0].field[1]?.extraDrive).toBe(save === 2);
  },
);
