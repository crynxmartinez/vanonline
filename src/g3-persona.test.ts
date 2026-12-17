import { expect, it } from "vitest";
import { cards, skillsFor } from "./cards";
import { legal, apply, ready, start, ride, type State } from "./game";
import { gradeThree } from "./grade-three-data";
import { retire } from "./bt01";
import { power, compareBattle } from "./battle";
import { project } from "../server/projection";
const bosses = [
  1, 4, 5, 6, 8, 9, 10, 13, 28, 33, 35, 36, 2002, 2004, 2005, 2006, 2007, 2009,
  2011, 2021, 3001, 3002, 3004, 3006, 3008, 3009, 3013, 3018, 3020, 4001, 4004,
  4005, 4006, 4008, 4020, 4027, 4032, 5001, 5002, 5004, 5005, 5006, 5007, 5009,
  5027, 5036, 6001, 6002, 6004, 6005, 6006, 7001, 7002, 7003, 7016,
];
const card = (key: number, id = String(key)) => ({ key, id });
const unit = (key: number, id?: string) => ready(card(key, id));
function setup(key: number, enemy = 21) {
  const s = start("Kagero", 881, 0);
  s.turn = 7;
  s.active = 0;
  s.phase = "main";
  for (const [i, p] of s.players.entries()) {
    p.personaSet = p.roundTwo = p.approvedSet = true;
    p.deck = Array.from({ length: 25 }, (_, j) => card(21, "deck" + i + j));
    p.soul = p.deck.splice(0, 6);
    p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
    p.hand = [card(21, "hand" + i)];
    p.field = [null, unit(i ? enemy : key, "boss" + i), null, null, null, null];
  }
  return s;
}
function choose(s: State, ...values: (number | string)[]) {
  for (const v of values) {
    const m = legal(s).find((m) =>
      typeof v === "number"
        ? m.kind === "pick" && m.value === v
        : m.kind === v || (m.kind === "skill" && m.effect === v),
    );
    if (!m)
      throw Error(
        "missing " +
          v +
          " in " +
          JSON.stringify(s.steps[0] ?? s.phase) +
          " " +
          JSON.stringify(legal(s).slice(0, 4)),
      );
    s = apply(s, m);
  }
  return s;
}
function attack(s: State, to = 1) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from: 1, to, boost: false });
}
it("audits all 94 printings and all 55 Persona-only bosses", () => {
  const g = Object.values(cards).filter((c) => c.grade === 3);
  expect(bosses).toHaveLength(55);
  expect(g).toHaveLength(94);
  expect(Object.keys(gradeThree)).toHaveLength(63);
  for (const key of bosses) {
    const c = cards[key];
    expect(c.grade).toBe(3);
    expect(c.skills.length).toBeGreaterThan(0);
    expect(
      c.skills.every((a) => a.zone === "Persona"),
      c.name,
    ).toBe(true);
    const s = setup(21);
    s.players[0].field[0] = unit(key);
    s.players[0].hand.push(card(key, "copy"));
    s.players[0].drop.push(card(key, "drop"));
    expect(
      legal(s).filter((m) => m.kind === "skill" && m.slot !== 1),
      c.name,
    ).toEqual([]);
  }
  expect(skillsFor(cards[1], true, true, false)[1].zone).toBe("Field");
});
it("Alfred fills the last open circle and shares neither the bonus nor the activation with a second copy", () => {
  const s = setup(1),
    p = s.players[0];
  for (const j of [0, 2, 3, 4]) p.field[j] = unit(21, "a" + j);
  p.deck.push(card(2));
  const n = choose(s, "bladeCall", 2, 5, 0);
  expect(n.players[0].field[0]?.bonus).toBe(5);
  expect(n.players[0].field[5]?.bonus).toBe(3);
  expect(legal(n).some((m) => m.kind === "skill")).toBe(false);
});
it("Overlord stands only on Ally hit, must attack Persona and pays once", () => {
  let s = setup(4);
  s.players[1].field[0] = unit(41);
  s.players[1].field[2] = unit(41, "other");
  s = choose(
    attack(choose(s, "ignite", 0), 0),
    "pass",
    "reveal",
    "collect",
    "reveal",
    "collect",
    0,
    0,
  );
  expect(s.players[0].field[1]).toMatchObject({
    bonus: 10,
    rest: false,
    singleDrive: true,
  });
  expect(s.players[0].hand).toHaveLength(2);
  expect(legal(s).filter((m) => m.kind === "strike")).toEqual([
    { kind: "strike", from: 1, to: 1, boost: false },
  ]);
  expect(attack(s).attack?.drive).toBe(1);
});
it("Aleph loads one of each, pays two, then vents the exact trio to restore two", () => {
  let s = setup(21);
  const p = s.players[0];
  p.drop = [card(14), card(48), card(24), card(14, "spare")];
  p.soul = [];
  ride(s, p, card(5));
  p.soul.shift();
  s = choose(s, 0, 0, 0, "fury", 0, 0, 0, 0, 1);
  expect(s.players[0].field[1]).toMatchObject({
    bonus: 5,
    critical: 2,
    extraDrive: true,
  });
  expect(s.players[0].soul).toEqual([]);
  expect(s.players[0].damage.every((d) => d.up)).toBe(true);
});
it("Amaterasu keeps one of two private cards, draws or refunds only her first drive", () => {
  let s = setup(6);
  s.players[0].damage[0].up = false;
  s.players[0].deck.push(card(46), card(14), card(21, "essence"));
  s = choose(s, "insight");
  expect(project(s, 1).state.players[1].deck.some((c) => c.key === 46)).toBe(
    false,
  );
  expect(project(s, 0).state.players[0].deck.at(-2)?.key).toBe(46);
  const drew = choose(s, 0, 0);
  expect(drew.players[0].field[1]?.bonus).toBe(3);
  expect(drew.players[0].hand.at(-1)?.key).toBe(14);
  s = choose(attack(choose(s, 1, 1)), "pass", "reveal", 0);
  expect(s.check?.key).toBe(46);
  expect(s.players[0].damage[0].up).toBe(true);
});
it("Asura stands twice and grants one Critical only at close", () => {
  let s = setup(8),
    p = s.players[0];
  p.deck.push(card(1), card(21, "g2"));
  p.field[0] = unit(41);
  p.field[0].rest = true;
  p.field[2] = unit(42);
  p.field[2].rest = true;
  s.players[1].field[0] = unit(42, "target");
  s = choose(
    attack(s, 0),
    "pass",
    "reveal",
    0,
    "collect",
    "reveal",
    0,
    2,
    "collect",
  );
  expect(s.players[0].field[2]).toMatchObject({
    rest: false,
    bonus: 5,
    critical: 1,
  });
  expect(choose(s, 2).players[0].field[2]?.critical).toBe(2);
});
it("Lohengrin has a live Ally-only bonus and draws two for a second front retirement", () => {
  let s = setup(9);
  s.phase = "ride";
  s.players[1].field[0] = unit(21);
  s.players[1].field[2] = unit(21, "other");
  s = choose(s, "main");
  expect(s.players[0].field[1]?.bonus).toBe(0);
  const a = attack(s, 0);
  expect(compareBattle(a).attack - compareBattle(attack(s)).attack).toBe(10);
  s = choose(
    a,
    "pass",
    "reveal",
    "collect",
    "reveal",
    "collect",
    0,
    0,
    0,
    0,
    2,
  );
  expect(s.players[0].hand).toHaveLength(5);
  expect(s.players[1].drop).toHaveLength(2);
});
it("Gancelot calls to an open front circle and rescues only from an opposing effect", () => {
  let s = setup(21);
  const p = s.players[0];
  p.deck.push(card(2));
  p.field[0] = unit(41);
  ride(s, p, card(10));
  s = choose(s, 0, 2);
  expect(legal(s)).toEqual([{ kind: "pick", value: 2 }]);
  s = choose(s, 2);
  s.players[0].hand.push(card(42));
  s.active = 1;
  const battle = structuredClone(s);
  retire(battle, battle.players[0], 2, true);
  expect(battle.steps).toHaveLength(0);
  retire(s, s.players[0], 2);
  s = choose(s, 0);
  expect(s.players[0].hand[0].key).toBe(2);
  expect(s.players[0].drop.some((x) => x.key === 2)).toBe(false);
});
it("Vortex restores a face-down damage at five and powers up per retirement", () => {
  let s = setup(13);
  s.phase = "ride";
  s.players[0].damage[3].up = false;
  s.players[1].field[2] = unit(21);
  s = choose(s, "main", 3, "vortex", 0, 0, 2);
  expect(s.players[0].field[1]?.bonus).toBe(10);
});
it("Mandala chooses a copy from hand or field and protects matching Allies only for Soul payment", () => {
  const s = setup(21, 5001);
  const q = s.players[1];
  q.hand.push(card(5001));
  q.field[0] = unit(5001, "copy");
  q.field[2] = unit(5001, "spare");
  const a = choose(attack(s), 0);
  const disc = choose(a, 0, 1),
    sent = choose(a, 1, 0);
  expect(disc.attack?.attackBonus).toBe(-10);
  expect(disc.players[1].field[2]?.approvedData?.mandalaProtected).toBeFalsy();
  expect(sent.players[1].field[2]?.approvedData?.mandalaProtected).toBe(true);
  expect(sent.players[1].soul.at(-1)?.id).toBe("copy");
});
it("Imperial Daughter vents two to defend, counting completed pairs", () => {
  const s = setup(21, 6006);
  for (const i of [0, 2, 3]) s.players[0].field[i] = unit(41, "ally" + i);
  const a = attack(s),
    b = choose(a, 0, 0);
  expect(power(b, 1, 1) - power(a, 1, 1)).toBe(5);
  expect(project(b, 1).state.attack?.approvedData?.imperial).toBe(5);
});
it.each([true, false])(
  "a replacement must resolve before Vortex or Lohengrin earns a retirement bonus (saved=%s)",
  (save) => {
    const v = setup(13, 10);
    v.players[1].field[2] = unit(2);
    let s = choose(v, "vortex", 0, 0, 2);
    expect(s.players[0].field[1]?.bonus).toBe(0);
    s = choose(s, save ? 0 : "skip");
    expect(s.players[0].field[1]?.bonus).toBe(save ? 0 : 5);
    const l = setup(9, 10);
    l.players[1].field[0] = unit(21);
    l.players[1].field[2] = unit(2);
    s = choose(
      attack(l, 0),
      "pass",
      "reveal",
      "collect",
      "reveal",
      "collect",
      0,
      0,
      0,
      0,
      2,
    );
    expect(s.players[0].hand.length).toBe(3);
    s = choose(s, save ? 0 : "skip");
    expect(s.players[0].hand.length).toBe(save ? 3 : 5);
  },
);
it("Vortex cannot pay to retire only an immune Ally", () => {
  const s = setup(13);
  s.players[1].field[0] = unit(6011);
  s.players[1].hand.push(...s.players[1].deck.splice(0, 3));
  expect(legal(s).some((m) => m.kind === "skill")).toBe(false);
  s.players[1].hand.pop();
  expect(legal(s).some((m) => m.kind === "skill")).toBe(true);
});
