import { it, expect } from "vitest";
import { apply, legal, ready, start, place, type State } from "./game";
import { teams } from "./cards";
import { approvedHook } from "./approved";
import { retire } from "./bt01";
import { beginRun } from "./records";
import { exportReplay, importReplay } from "./review";
import { builtins } from "./workshop";

const card = (key: number, id = String(key)) => ({ id, key });
const unit = (key: number, id?: string) => ready(card(key, id));
function setup(key = 2004) {
  const s = start(teams[0], 11, 0);
  s.turn = 7;
  s.active = 0;
  s.phase = "main";
  for (const [i, p] of s.players.entries()) {
    p.supportSet = p.personaSet = p.approvedSet = p.roundTwo = true;
    p.field = [null, unit(i ? 21 : key, "P" + i), null, null, null, null];
    p.deck = Array.from({ length: 30 }, (_, j) => card(42, "D" + i + "-" + j));
    p.soul = p.deck.splice(0, 8);
    p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
    p.hand = [card(42, "H" + i)];
    p.drop = [];
  }
  return s;
}
function use(s: State, slot = 0, target = -1) {
  const m = legal(s).find(
    (m) => m.kind === "skill" && m.slot === slot && m.target === target,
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
function attack(s: State, from = 0, to = 1, boost = false) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to, boost });
}
it.each([
  [14, 24],
  [48, 14],
])("Aleph material %i may replace its draw", (key, other) => {
  const s = setup(5),
    p = s.players[0];
  p.field[0] = unit(key);
  p.drop = [card(other)];
  const n = use(s);
  expect(
    pick(n, 0)
      .players[0].soul.slice(-2)
      .map((c) => c.key),
  ).toEqual([key, other]);
  expect(apply(n, { kind: "skip" }).players[0].hand).toHaveLength(2);
});
it("Nehalem weakens the grade two in front of a retired unit", () => {
  const s = setup(),
    [p, q] = s.players;
  q.field[0] = unit(21);
  q.field[3] = unit(42);
  place(s, p, card(22), 0);
  expect(pick(s, 0).players[1].field[0]?.bonus).toBe(-3);
});
it("Lien can use a different ACT while Rested", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(43);
  p.field[0].rest = true;
  const n = pick(use(s), 0).players[0];
  expect(n.soul.at(-1)?.key).toBe(43);
  expect(n.deck[0].id).toBe("H0");
});
it("Gojo can retrieve the discarded Overlord only after drawing", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(49);
  p.hand = [card(4)];
  const n = pick(use(s), 0);
  expect(n.players[0].hand).toHaveLength(1);
  expect(pick(n, 1).players[0].soul.at(-1)?.key).toBe(4);
});
it("Hungry Dumpty and Wonder Boy can Essence once on placement", () => {
  for (const key of [59, 75]) {
    const s = setup(),
      p = s.players[0];
    p.drop = [card(21)];
    place(s, p, card(key), 0);
    const n = key === 75 ? pick(s, 0) : s;
    expect(pick(n, 1).players[0].soul).toHaveLength(9);
  }
});
it("Ruin Shade checks the two milled cards alone", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(2003);
  p.deck.push(card(2050));
  expect(pick(attack(s), 1).attack?.attackBonus).toBe(5);
  p.supportSet = false;
  expect(pick(attack(s), 1).attack?.attackBonus).toBe(3);
});
it("Kimnara has a free path against three grade two Allies", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(2032);
  p.damage = [];
  for (const i of [0, 2, 3]) q.field[i] = unit(21, String(i));
  q.field[4] = unit(44);
  const n = pick(use(s), 4);
  expect(n.players[1].field[4]).toBeNull();
  expect(n.players[0].soul.at(-1)?.key).toBe(2032);
});
it("Luck Bird may Vent the last card without a power grant", () => {
  const s = setup(),
    p = s.players[0];
  p.soul.length = 1;
  place(s, p, card(2033), 0);
  const n = pick(s, 0).players[0];
  expect(n.soul).toHaveLength(0);
  expect(n.hand).toHaveLength(2);
  expect(n.field[0]?.bonus).toBe(0);
});
it("Blazing Core trades only a grade one or lower card for a draw", () => {
  const s = setup(2005),
    p = s.players[0];
  p.hand.push(card(21));
  place(s, p, card(2031), 0);
  expect(legal(s)).not.toContainEqual({ kind: "pick", value: 1 });
  expect(pick(s, 0).players[0].soul.at(-1)?.id).toBe("H0");
});
it("Skyptero replaces the cost and recovery only after attacking", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(2034);
  p.field[0].approvedData = { attacked: true };
  retire(s, p, 0);
  const n = pick(s, 3).players[0];
  expect(n.deck[0].key).toBe(2034);
  expect(n.hand).toHaveLength(2);
});
it("Evil Shade, Iron Tail, and One Who Gazes each expose a second ACT", () => {
  for (const [key, boss] of [
    [2051, 2002],
    [2061, 2005],
    [2066, 2007],
  ]) {
    const s = setup(boss),
      p = s.players[0];
    p.field[0] = unit(key);
    p.field[2] = unit(21);
    p.soul.length = 1;
    const n = pick(use(s), key === 2066 ? 0 : 2).players[0];
    if (key === 2051) expect(n.drop).toHaveLength(2);
    else expect(n.field[key === 2061 ? 2 : 0]?.bonus).toBe(3);
  }
});
it("Cannon Gear moves another Ally without replaying placement", () => {
  const s = setup(),
    p = s.players[0];
  p.field[2] = unit(34);
  p.field[3] = unit(59);
  p.damage = [];
  place(s, p, card(2070), 0);
  const n = pick(s, 2, 3);
  expect(n.players[0].field[2]?.key).toBe(59);
  expect(n.steps).toHaveLength(0);
});
it("Lady Bomb may move to an open back circle after freezing a back row Ally", () => {
  const s = setup(),
    [p, q] = s.players;
  q.field[3] = unit(21);
  place(s, p, card(2076), 0);
  const n = pick(s, 0, 3, 4);
  expect(n.players[0].field[4]?.key).toBe(2076);
  expect(n.players[1].field[3]?.frozen).toBe(true);
});
it("Young Pegasus and Queen react to bulk Vent and Persona Stand events", () => {
  const s = setup(),
    p = s.players[0];
  p.field[2] = unit(2015);
  p.field[0] = unit(30);
  p.field[3] = unit(31);
  p.field[3].rest = true;
  approvedHook(s, "vent", 0, 3, p.field[1]!);
  approvedHook(s, "personaStand", 0, 0, p.field[0], p.field[1]!);
  expect(p.field[2].bonus).toBe(5);
  expect(pick(s, 0).players[0].field[3]?.rest).toBe(false);
});
it("Alfred's Persona call grants Wingal's bonus and enables Blaster Blade's single Flip", () => {
  const s = setup(1),
    [p, q] = s.players;
  p.field[3] = unit(44);
  p.deck.push(card(2));
  p.damage.length = 2;
  p.soul = [];
  q.field[2] = unit(42);
  const m = legal(s).find(
    (m) => m.kind === "skill" && m.effect === "bladeCall",
  )!;
  const n = pick(apply(s, m), 2, 0, 3, 1, 2);
  expect(n.players[0].field[0]?.bonus).toBe(6);
  expect(n.players[1].field[2]).toBeNull();
});
it("Libra's boosted miss permits a bottom-deck return only with empty Soul", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(17);
  p.field[3] = unit(44);
  p.soul = [];
  q.field[1]!.bonus = 30;
  const n = pick(apply(attack(s, 0, 1, true), { kind: "pass" }), 0, 1, 0);
  expect(n.players[0].deck[0].id).toBe("H0");
});
it("Mocha and Wiseman respond to different conditions and limits", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(18);
  p.field[2] = unit(26);
  approvedHook(s, "look", 0, -1, p.field[1]!, undefined, 5);
  approvedHook(s, "counterDrive", 0, -1, p.field[1]!);
  approvedHook(s, "counterDrive", 0, -1, p.field[1]!);
  expect(p.field[2].bonus).toBe(6);
  expect(attack(s).attack?.attackBonus).toBe(3);
});
it("Tejas's hit helps a Standing Persona and Randolf, and Jarran can move", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(23);
  p.field[2] = unit(41);
  p.field[3] = unit(50);
  q.field[3] = unit(42);
  const n = pick(apply(attack(s, 0, 3, true), { kind: "pass" }), 5).players[0];
  expect(n.field[1]?.bonus).toBe(3);
  expect(n.field[2]?.bonus).toBe(5);
  expect(n.field[5]?.key).toBe(50);
});
it("King grants the extra power only after a previous Persona stand", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(30);
  p.field[3] = unit(31);
  p.field[2] = unit(21);
  p.field[2].rest = true;
  p.supportTurn = { personaStood: ["21"] };
  const n = pick(apply(attack(s, 0, 1, true), { kind: "pass" }), 0, 2);
  expect(n.players[0].field[2]).toMatchObject({ rest: false, bonus: 3 });
});
it("Blightops' free Shieldon is Rested and cannot use the vacated circle", () => {
  const s = setup(33),
    p = s.players[0];
  p.field[0] = unit(34);
  p.drop = [card(67)];
  p.damage = [];
  const n = pick(attack(s, 1), 0, 0, 0, 67);
  expect(legal(n)).not.toContainEqual({ kind: "pick", value: 0 });
  expect(pick(n, 2).players[0].field[2]).toMatchObject({
    key: 67,
    rest: true,
    bonus: 3,
  });
});
it("Blueblood's optional mill checks grade and is limited across copies", () => {
  const s = setup(),
    p = s.players[0];
  place(s, p, card(38), 0, "drop");
  const n = pick(s, 1);
  expect(n.players[0].field[0]?.bonus).toBe(3);
  place(n, n.players[0], card(38, "copy"), 2, "drop");
  expect(n.steps).toHaveLength(0);
});
it("Gemini and Clay-doll Mechanic offer the top/bottom choice", () => {
  const s = setup(4008),
    p = s.players[0];
  p.field[0] = unit(54);
  p.damage[0].up = false;
  const n = pick(use(s), 0, 1);
  expect(n.players[0].deck[0]).toEqual(p.deck.at(-1));
  place(n, n.players[0], card(62), 0);
  expect(pick(n, 1, 1).players[0].deck[0]).toEqual(p.deck.at(-2));
});
it("Tough Boy only powers a Standing Ally", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(60);
  p.field[0].rest = true;
  p.field[2] = unit(21);
  approvedHook(s, "personaRest", 0, 0, p.field[0], p.field[1]!);
  expect(legal(s)).toEqual([{ kind: "pick", value: 2 }]);
  expect(pick(s, 2).players[0].field[2]?.bonus).toBe(3);
});
it("Shout can leave a revealed grade two on top while the opponent resolves", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(61);
  p.deck.push(card(21));
  const n = pick(use(s), 1);
  expect(n.players[0].deck.at(-1)?.key).toBe(21);
  expect(n.players[1].soul).toHaveLength(q.soul.length + 1);
});
it("Sonic Noa checks the sacrificed Ally's attack before drawing", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(21);
  p.field[2] = unit(21, "attacked");
  p.field[2].approvedData = { attacked: true };
  p.field[3] = unit(66);
  const n = pick(apply(attack(s, 0, 1, true), { kind: "pass" }), 2, 1);
  expect(n.players[0].hand.at(-1)).toEqual(p.deck.at(-2));
});
it("Voidmaster powers Chigasumi, while Dreadmaster's Vent alternative does not", () => {
  const s = setup(35),
    p = s.players[0];
  p.field[0] = unit(21);
  p.field[2] = unit(68);
  p.field[3] = unit(69);
  const n = pick(apply(attack(s, 0, 1, true), { kind: "pass" }), 2, 0, 0, 0);
  expect(n.players[0].field[2]?.bonus).toBe(0);
  expect(n.players[0].soul.length).toBe(6);
  p.hand = [];
  expect(pick(attack(s, 1), 0, 0).players[0].field[2]?.bonus).toBe(3);
});
it("Demon Eater enables both Nightmare Baby and Blue Dust's larger Essence", () => {
  const s = setup(36),
    [p, q] = s.players;
  p.field[0] = unit(71);
  p.field[4] = unit(72);
  q.field[0] = unit(42);
  const n = pick(use(s, 1), 0, 0, 0, 0, 0);
  expect(pick(attack(n, 1, 1, true), 1).attack?.attackBonus).toBe(5);
  n.players[0].field[0]!.bonus = 9;
  const b = pick(apply(attack(n), { kind: "pass" }), 2);
  expect(b.players[0].soul.length).toBe(n.players[0].soul.length + 2);
});
it("Karma Queen's free rest does not prevent the next stand", () => {
  const s = setup(4032),
    [p, q] = s.players;
  q.field[0] = unit(21);
  place(s, p, card(79), 0);
  const n = pick(s, 0, 0);
  expect(n.players[1].field[0]?.rest).toBe(true);
  expect(n.players[1].field[0]?.frozen).toBeFalsy();
});
it("Nightmist may Vent but must still retire an Ally", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(21);
  p.drop = [card(2013)];
  p.damage = [];
  p.supportTurn = { personaDropCall: true };
  const n = pick(use(s, -2, 0), 0, 0, 0, 2).players[0];
  expect(n.field[2]?.key).toBe(2013);
  expect(n.drop.at(-1)?.key).toBe(21);
});
it("Soul Saver's Vent and Blazing Flare's simultaneous retirements trigger watchers", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(2015);
  expect(pick(use(s, 1), 3, 0, 0, 0).players[0].field[0]?.bonus).toBe(5);
  p.field[0] = unit(2016);
  p.field[1] = unit(2005);
  q.field[0] = unit(21);
  q.field[3] = unit(42);
  expect(pick(use(s, 1), 5, 0, 0, 0, 0, 0, 0).players[0].field[0]?.bonus).toBe(
    9,
  );
});
it("Akane adds the two Garmore hounds to the small cost and retains its bonus", () => {
  const s = setup(4020),
    p = s.players[0];
  p.deck.push(card(4081), card(4082));
  place(s, p, card(2029), 0);
  const n = pick(s, 1, 0);
  for (const key of [4081, 4082])
    expect(pick(n, key, 2).players[0].field[2]?.bonus).toBe(3);
});
it("Pongal can replace its search with Essence when Soul Saver is Persona", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(2030);
  expect(pick(use(s), 0, 1).players[0].soul.length).toBe(10);
});
it("Barron chooses two distinct other units when Essence adds two together", () => {
  const s = setup(),
    p = s.players[0];
  s.players[1].field[1] = unit(2004, "opponent");
  p.field[0] = unit(71);
  p.field[0].bonus = 10;
  p.field[2] = unit(2028);
  const n = pick(apply(attack(s), { kind: "pass" }), 0);
  expect(legal(n)).toEqual([{ kind: "pick", value: 1 }, { kind: "skip" }]);
  expect(pick(n, 1).players[0].field[1]?.bonus).toBe(3);
});
it("Geograph Giant can Stand after a pair, gaining its own bonus", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(2040);
  p.field[0].rest = true;
  approvedHook(s, "personaStandPair", 0, 2, p.field[1]!);
  expect(pick(s, 0).players[0].field[0]).toMatchObject({
    rest: false,
    bonus: 5,
  });
});
it("Cyclone Blitz and Phantom Black have conditional alternative costs", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(2043);
  p.field[0].approvedData = { origin: "deck" };
  p.drop = [card(21)];
  expect(pick(attack(s), 0, 0).players[0].deck[0].key).toBe(21);
  p.field[0] = unit(21);
  p.field[3] = unit(2077);
  for (const i of [0, 2]) {
    q.field[i] = unit(21, "q" + i);
    q.field[i]!.frozen = true;
  }
  const n = pick(attack(s, 0, 1, true), 1, 0);
  expect(n.attack?.approvedData?.noIntercept).toBe(true);
  expect(n.players[0].soul.length).toBe(7);
});
it("Samurai Spirit and Blazer Idols check battle phase and different names", () => {
  const s = setup(),
    p = s.players[0];
  s.phase = "battle";
  p.field[0] = unit(2052);
  place(s, p, card(2050), 2, "drop");
  expect(p.field[2]?.bonus).toBe(5);
  place(s, p, card(2075), 3);
  expect(pick(s, 0).players[0].field[0]?.bonus).toBe(5);
});
it("Reas and Cray Soldier can transfer power to the Persona", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(21);
  p.field[3] = unit(2072);
  place(s, p, card(2062), 2);
  const n = pick(s, 0, 1);
  const x = pick(apply(attack(n, 0, 1, true), { kind: "pass" }), 1);
  expect(x.players[0].field[1]?.bonus).toBe(6);
  expect(x.players[0].field[3]?.rest).toBe(true);
});
it("support replay marker is explicit and does not upgrade an old recording", () => {
  const r = beginRun(builtins[0], builtins[1], 0, 33);
  r.result = {
    won: false,
    reason: "Surrender",
    turn: 0,
    damage: 0,
    finished: 1,
  };
  const raw = exportReplay(r),
    data = JSON.parse(raw);
  expect(importReplay(raw).setup.supportSet).toBe(true);
  expect(importReplay(raw).setup.chainSet).toBe(true);
  delete data.chainSet;
  const previous=importReplay(JSON.stringify(data));
  expect(previous.setup.chainSet).toBeUndefined();
  expect(previous.setup.supportSet).toBe(true);
  delete data.supportSet;
  expect(importReplay(JSON.stringify(data)).setup.supportSet).toBeUndefined();
  data.supportSet = "false";
  expect(() => importReplay(JSON.stringify(data))).toThrow(
    "Invalid replay header",
  );
});
it("Hercules chooses Persona only if every opposing Ally is Rested", () => {
  const s = setup(),
    [p, q] = s.players;
  p.field[0] = unit(40);
  p.field[0].bonus = 10;
  q.field[0] = unit(42);
  const hit = () => apply(attack(s), { kind: "pass" });
  expect(legal(hit())).not.toContainEqual({ kind: "pick", value: 1 });
  q.field[0].rest = true;
  expect(pick(hit(), 1).players[0].field[1]?.bonus).toBe(5);
});
it("Seifried calls Panther on a drive check and Panther can move forward", () => {
  const s = setup(2009),
    p = s.players[0];
  p.deck.push(card(2022));
  const a = apply(apply(attack(s, 1), { kind: "pass" }), { kind: "reveal" });
  const n = pick(apply(pick(a, 3), { kind: "collect" }), 0);
  expect(n.players[0].field[0]).toMatchObject({ key: 2022, bonus: 5 });
  expect(n.players[0].field[3]).toBeNull();
});
it("Dudley Dan powers a small unit only when called to a back circle", () => {
  const s = setup(),
    p = s.players[0];
  p.field[4] = unit(2023);
  p.deck.push(card(44));
  const n = pick(attack(s, 1, 1, true), 0, 0, 44);
  expect(pick(n, 3).players[0].field[3]?.bonus).toBe(3);
  expect(pick(n, 0).players[0].field[0]?.bonus).toBe(0);
});
it("Cutlass counts remaining Drop grades after binding and calling", () => {
  const s = setup(),
    p = s.players[0];
  p.soul = [];
  p.drop = [card(2025), card(2025, "copy"), card(44), card(21), card(2004)];
  const n = pick(use(s, -2, 0), 1, 2, 1);
  expect(n.players[0].field[2]?.rest).toBe(true);
  expect(n.players[0].soul).toHaveLength(1);
});
it("Aqua can put a card on bottom after a Persona call", () => {
  const s = setup(),
    p = s.players[0];
  p.field[0] = unit(2036);
  p.field[0].approvedData = { personaCall: true };
  p.field[2] = unit(21);
  approvedHook(s, "placement", 0, 0, p.field[0]);
  expect(pick(s, 2, 1, 0).players[0].deck[0].id).toBe("H0");
});
it("Assault Squad moves to the back row after Standing as Persona booster", () => {
  const s = setup(21),
    p = s.players[0];
  p.field[4] = unit(2044);
  const a = apply(apply(attack(s, 1, 1, true), { kind: "pass" }), {
    kind: "reveal",
  });
  const n = pick(apply(a, { kind: "collect" }), 3);
  expect(n.players[0].field[3]).toMatchObject({ key: 2044, rest: false });
});
it("Silver Wolf powers the Persona's grade zero call directly in front", () => {
  const s = setup(),
    p = s.players[0];
  p.field[3] = unit(2079);
  p.field[0] = unit(4082);
  p.field[0].approvedData = { personaCall: true };
  approvedHook(s, "placement", 0, 0, p.field[0]);
  expect(p.field[0].bonus).toBe(3);
});
