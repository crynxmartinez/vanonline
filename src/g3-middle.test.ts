import { describe, expect, it } from "vitest";
import {
  actor,
  apply,
  legal,
  place,
  ready,
  ride,
  start,
  type State,
} from "./game";
import { approvedHook } from "./approved";
import { retire } from "./bt01";
import { compareBattle, power } from "./battle";
import { info } from "./cards";
import { routePosition } from "./routes";

const card = (key: number, id = String(key)) => ({ key, id });
const unit = (key: number, id = String(key)) => ready(card(key, id));
const skip = (s: State) => apply(s, { kind: "skip" });
function board(key: number) {
  const s = start("Royal Paladin", 17, 0);
  s.turn = 5;
  s.phase = "main";
  for (const [seat, p] of s.players.entries()) {
    p.personaSet = p.approvedSet = p.roundTwo = true;
    p.field = [null, unit(seat ? 22 : key, "v" + seat), null, null, null, null];
    p.hand = [card(22, "h" + seat), card(23, "j" + seat)];
    p.deck = Array.from({ length: 16 }, (_, j) =>
      card(23, "d" + seat + "-" + j),
    );
    p.damage = Array.from({ length: 2 }, (_, j) => ({
      ...card(23, "f" + seat + "-" + j),
      up: true,
    }));
    p.soul = Array.from({ length: 6 }, (_, j) =>
      card(23, "s" + seat + "-" + j),
    );
  }
  return s;
}
function pick(s: State, ...values: number[]) {
  for (const value of values) s = apply(s, { kind: "pick", value });
  return s;
}
const skill = (s: State, slot = 1, target = -1) =>
  legal(s).find(
    (m) =>
      m.kind === "skill" &&
      m.effect === "approved" &&
      m.slot === slot &&
      m.target === target,
  );
const use = (s: State, slot = 1, target = -1) =>
  apply(s, skill(s, slot, target)!);
function strike(s: State, from = 1, boost = false, to = 1) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to, boost });
}
function check(s: State) {
  return apply(apply(s, { kind: "reveal" }), { kind: "collect" });
}
function resolveAttack(s: State) {
  s = apply(s, { kind: "pass" });
  while (s.phase === "drive" && !s.steps.length) s = check(s);
  return s;
}
function loseBattle(s: State) {
  s.players[1].field[1]!.bonus = 40;
  return resolveAttack(s);
}

describe("BT03 grade 3 Persona edition", () => {
  it("3001 Stil Vampir counts the chosen grade and restores the opponent’s choice", () => {
    const s = board(3001),
      [p, q] = s.players;
    p.damage.push({ ...card(22, "f3"), up: true });
    q.field[0] = unit(42);
    q.field[2] = unit(42, "protected");
    q.field[2].approvedData = { mandalaProtected: true };
    const forced = pick(use(s), 0, 1, 2, 0, 0, 0, 0, 0, 0);
    expect(legal(forced)).toEqual([{ kind: "pick", value: 0 }]);
    const x = pick(forced, 0);
    expect(x.players[0].field[1]?.critical).toBe(2);
    expect(x.players[1].field[1]?.key).toBe(42);
    const end = apply(apply(x, { kind: "battle" }), { kind: "end" });
    expect(actor(end)).toBe(1);
    expect(pick(end, 6).players[1].field[1]?.id).toBe("v1");
  });
  it("3002 Amon takes the extra Essence before evaluating ten Soul", () => {
    const s = board(3002),
      [p, q] = s.players;
    p.soul.push(card(23, "extra"), card(23, "extra2"));
    p.field[0] = unit(22);
    p.field[2] = unit(42);
    q.field[0] = unit(22, "enemy");
    const first = pick(use(s), 0, 0);
    expect(actor(first)).toBe(1);
    const x = pick(first, 0).players[0];
    expect(x.soul).toHaveLength(10);
    expect(x.field[1]?.critical).toBe(2);
    expect(pick(use(s), 0, 2, 0).players[0].soul).toHaveLength(9);
  });
  it("3003 Alice permits a Workeroid call when ridden", () => {
    const s = board(22),
      p = s.players[0];
    p.soul.push(card(6021));
    ride(s, p, card(3003));
    const called = pick(s, 6, 0).players[0].field[0]!;
    expect(called.key).toBe(6021);
    expect(called.effects).toContainEqual(
      expect.objectContaining({ sourceId: "3003", amount: 5 }),
    );
  });
  it("3004 Gigarex only returns a unit after battle, to the retired Ally’s open circle as Rest", () => {
    const s = board(3004),
      p = s.players[0];
    p.field[0] = unit(42);
    p.field[2] = unit(3004, "ally");
    const x = pick(strike(s), 0, 0);
    expect(x.players[0].field[1]?.bonus).toBe(8);
    expect(x.players[0].field[2]?.bonus).toBe(5);
    const damage = resolveAttack(x);
    expect(damage.steps).toHaveLength(0);
    expect(pick(check(damage), 42).players[0].field[0]).toMatchObject({
      key: 42,
      rest: true,
    });
    damage.players[0].field[0] = unit(23);
    expect(check(damage).steps).toHaveLength(0);
  });
  it("3005 Palamedes charges Soul and counts both grade 3 units", () => {
    const s = board(3004),
      p = s.players[0];
    place(s, p, card(3005), 0);
    expect(p.soul).toHaveLength(7);
    expect(power(s, 0, 0)).toBe(info(card(3005)).power + 5);
  });
  it("3006 Full Moon exchange is optional and independent from her ACT", () => {
    const s = board(3007),
      p = s.players[0];
    ride(s, p, card(3006));
    expect(skip(s).players[0].deck).toHaveLength(16);
    const x = pick(s, 0);
    expect(x.players[0].hand.at(-1)?.id).toBe("d0-15");
    expect(x.players[0].soul.at(-1)?.id).toBe("h0");
    const done = pick(use(x), 0, 1, 0);
    expect(skill(done)).toBeUndefined();
    expect(done.players[0].usedSkills).toContain("3006/3006.ACT.1");
  });
  it("3008 Cosmo Lord may Rest one or two, then pays one discard with five Rested Allies", () => {
    const s = board(3008),
      p = s.players[0];
    for (const i of [0, 2, 3, 4, 5]) {
      p.field[i] = unit(42, "u" + i);
      p.field[i]!.rest = i >= 3;
    }
    const first = pick(use(s), 0);
    expect(skip(first).players[0].field[1]?.bonus).toBe(3);
    const second = pick(first, 2);
    expect(second.players[0].field[1]?.bonus).toBe(6);
    const end = loseBattle(strike(second));
    const x = pick(end, 0, 1, 0).players[0];
    expect(x.field[1]).toMatchObject({
      rest: false,
      bonus: 11,
      singleDrive: true,
    });
    expect(x.hand).toHaveLength(3);
  });
  it("3009 Edel Rose moves Sieger to Soul, calls only to distinct open circles or grants a bonus", () => {
    const s = board(22),
      p = s.players[0];
    p.soul = [card(3022, "first")];
    p.deck.push(card(3022, "second"));
    p.hand.push(card(3009, "hand"));
    expect(skill(s, -1, 2)).toBeUndefined();
    p.field[0] = unit(42);
    ride(s, p, card(3009));
    const x = pick(s, 3022);
    expect(x.players[0].soul.at(-1)?.id).toBe("second");
    const calls = pick(use(x), 1, 0, 0, 2, 1);
    expect(legal(calls).map((m) => m.kind === "pick" && m.value)).toEqual([
      3, 4, 5,
    ]);
    expect(pick(calls, 3).players[0].field[3]?.id).toBe("second");
    expect(pick(use(x), 2, 0, 1).players[0].field[1]).toMatchObject({
      critical: 2,
      bonus: 5,
    });
  });
  it("3013 Robert privately takes one card and orders two, then moves only a matching grade to Soul", () => {
    const s = board(3013),
      q = s.players[1];
    q.field[0] = unit(22);
    q.field[2] = unit(42);
    const x = pick(use(s), 1, 1, 0);
    expect(x.players[0].hand.at(-1)?.id).toBe("d0-13");
    expect(x.players[0].deck.at(-1)?.id).toBe("d0-12");
    expect(x.players[0].deck[0].id).toBe("d0-14");
    const reveal = pick(use(x, 1, -2), 0, 0, 0);
    expect(legal(reveal)).toEqual([
      { kind: "pick", value: 0 },
      { kind: "skip" },
    ]);
    const done = pick(reveal, 0, 1);
    expect(done.players[0].field[1]?.bonus).toBe(5);
    expect(done.players[1].soul.at(-1)?.key).toBe(22);
    expect(done.players[0].deck[0].id).toBe("d0-12");
    expect(skill(done, 1, -2)).toBeUndefined();
  });
  it("retire immunity prevents forced retirement but cannot stop Robert's Soul move", () => {
    const s = board(3002),
      [p, q] = s.players;
    q.hand.push(card(22, "guard1"), card(22, "guard2"));
    q.field[0] = unit(6011);
    p.field[0] = unit(42);
    const paid = pick(use(s), 0, 0);
    expect(paid.players[1].field[0]?.key).toBe(6011);
    expect(paid.steps).toHaveLength(0);
    p.field[1] = unit(3013);
    p.deck.push(card(6011, "reveal"));
    const moved = pick(use(s, 1, -2), 0, 0, 0, 0, 0);
    expect(moved.players[1].soul.at(-1)?.key).toBe(6011);
  });
  it("3018 Galahad permits zero, one or two cards and grants the extra Power only for two", () => {
    const s = board(3064),
      p = s.players[0];
    p.soul.push(card(3037), card(3067));
    ride(s, p, card(3018));
    expect(skip(s).players[0].field[1]?.bonus).toBe(0);
    const first = pick(s, 0);
    expect(skip(first).players[0].hand).toHaveLength(2);
    const second = pick(first, 0);
    expect(second.players[0].hand).toHaveLength(2);
    expect(pick(use(second), 0, 1).players[0].field[1]).toMatchObject({
      bonus: 8,
      critical: 2,
      extraDrive: true,
    });
  });
  it("3019 Dual Axe can only retire opposing back row units", () => {
    const s = board(3019),
      q = s.players[1];
    q.field[0] = unit(22);
    q.field[3] = unit(42);
    q.field[4] = unit(42, "second");
    const paid = pick(use(s), 0, 1, 0);
    expect(legal(paid)).not.toContainEqual({ kind: "pick", value: 0 });
    expect(pick(paid, 3, 4).players[1].drop).toHaveLength(2);
  });
  it("3020 Daiyusha rewards same column Rest, checks 24k before Boost and only against a Persona", () => {
    const s = board(3020),
      p = s.players[0];
    for (const i of [0, 2, 3, 4]) p.field[i] = unit(42, "u" + i);
    s.players[1].field[0] = unit(22);
    const first = pick(use(s), 0);
    const low = strike(pick(first, 2), 1, true);
    expect(low.steps).toHaveLength(0);
    const high = pick(first, 3);
    expect(high.players[0].field[1]?.bonus).toBe(13);
    expect(compareBattle(strike(high, 1, false, 0)).critical).toBe(1);
    const x = pick(strike(high), 0);
    expect(compareBattle(x).critical).toBe(2);
    expect(x.attack?.drive).toBe(3);
  });
  it("3027 Manticore draws before putting Crimson Beast Tamer in Soul", () => {
    const s = board(22),
      p = s.players[0];
    p.deck.push(card(3014));
    place(s, p, card(3027), 2);
    const x = pick(s, 2);
    expect(power(x, 0, 2)).toBe(info(card(3027)).power + 5);
  });
  it("3033 Blastsaurus recovers only if the deck cannot supply a copy", () => {
    const s = board(3004),
      p = s.players[0];
    p.hand = [card(42)];
    p.field[0] = unit(3033);
    retire(s, p, 0);
    expect(pick(s, 0, 42).players[0].hand).toEqual([card(42)]);
    p.deck.push(card(3033, "replacement"));
    const paid = pick(s, 0);
    expect(skip(paid).players[0].hand).toHaveLength(0);
    expect(pick(paid, 3033, 0).players[0].field[0]).toMatchObject({
      bonus: 5,
      id: "replacement",
    });
  });
  it("3070 Secretary Angel reverses the draw order at six Soul", () => {
    const s = board(22),
      p = s.players[0];
    p.field[0] = unit(3070);
    expect(strike(s, 0).players[0].hand).toHaveLength(3);
    p.soul.pop();
    const low = strike(s, 0);
    expect(low.players[0].hand).toHaveLength(2);
    const x = pick(low, 0).players[0];
    expect(x.deck[0].id).toBe("h0");
    expect(x.hand.at(-1)?.id).toBe("d0-15");
  });
});

describe("BT04 grade 3 Persona edition", () => {
  it("4001 Phantom Blaster draws only if the opponent retires fewer than three", () => {
    const s = board(4001),
      [p, q] = s.players;
    for (const i of [0, 2, 3]) {
      p.field[i] = unit(22, "p" + i);
      q.field[i] = unit(22, "q" + i);
    }
    const paid = pick(use(s), 0, 1, 0, 2, 3);
    expect(actor(paid)).toBe(1);
    expect(pick(paid, 2, 3).players[0].hand).toHaveLength(3);
    p.soul.push(card(4024));
    const full = pick(use(s), 0, 1, 0, 2, 3, 0, 2, 3);
    expect(full.players[0].hand).toHaveLength(2);
    expect(full.players[0].field[1]).toMatchObject({ bonus: 10, critical: 2 });
    q.field.fill(null, 2);
    expect(pick(use(s), 0, 1, 0, 2, 3, 0).players[0].hand).toHaveLength(3);
  });
  it("4004 Storm chooses one reward, never both, at 25k before Boost", () => {
    const s = board(4004),
      p = s.players[0];
    p.soul.push(card(4054), card(4027));
    const low = strike(s);
    expect(compareBattle(low).critical).toBe(2);
    expect(low.steps).toHaveLength(0);
    p.soul.push(card(4056));
    const high = strike(s);
    const crit = pick(high, 1),
      drive = pick(high, 2);
    expect(compareBattle(crit).critical).toBe(2);
    expect(crit.attack?.drive).toBe(2);
    expect(compareBattle(drive).critical).toBe(1);
    expect(drive.attack?.drive).toBe(3);
  });
  it("4005 Giraffa must attack a Persona and retire a chosen frozen Ally to Counter Flip", () => {
    const s = board(4005),
      [p, q] = s.players;
    p.field[2] = unit(4016);
    q.field[0] = unit(22);
    q.field[4] = unit(42);
    expect(strike(s, 1, false, 0).steps).toHaveLength(0);
    const frozen = pick(strike(s), 0, 2, 0, 4);
    const hit = resolveAttack(frozen);
    const retired = pick(hit, 0);
    expect(retired.players[1].field[4]).toMatchObject({
      rest: true,
      frozen: true,
    });
    expect(pick(retired, 0).players[0].damage[0].up).toBe(true);
    expect(loseBattle(frozen).steps).toHaveLength(0);
  });
  it("4006 Eclipse waits until damage settles, and may find an Amber reference on a miss", () => {
    const s = board(4006),
      [p, q] = s.players;
    p.soul.push(card(4018));
    p.deck.splice(-3, 1, card(4073));
    q.field[0] = unit(22);
    q.field[2] = unit(42);
    const hit = resolveAttack(strike(s));
    expect(hit.steps).toHaveLength(0);
    const end = pick(check(hit), 2, 0, 1, 2, 0);
    expect(end.players[1].drop).toHaveLength(2);
    const inspect = pick(loseBattle(strike(s)), 0);
    expect(legal(inspect)).toEqual([
      { kind: "pick", value: 0 },
      { kind: "skip" },
    ]);
    expect(pick(inspect, 0).players[0].hand.at(-1)?.key).toBe(4073);
  });
  it("4008 Stern returns Dancing Wolf on a miss, with neither Flip nor discard", () => {
    const s = routePosition(2);
    for (const p of s.players) p.roundTwo = p.approvedSet = p.personaSet = true;
    const declared = strike(s, 1, true);
    const [a, b] = declared.players[1].hand;
    const miss = resolveAttack(
      apply(apply(declared, { kind: "guard", id: a.id }), {
        kind: "guard",
        id: b.id,
      }),
    );
    const returned = pick(miss, 1).players[0];
    expect(returned.hand.at(-1)?.key).toBe(4076);
    expect(returned.field[4]).toBeNull();
    expect(returned.damage.every((x) => x.up)).toBe(true);
    expect(skip(miss).players[0].field[4]?.key).toBe(4076);
    const success = pick(resolveAttack(declared), 0, 1, 0, 0).players[0];
    expect(success.field[4]).toMatchObject({ rest: false, bonus: 8 });
  });
  it("4009 Dark Metal calls an original 9000 unit marked for retirement", () => {
    const s = board(4001),
      p = s.players[0];
    p.field[0] = unit(4009);
    p.field[3] = unit(42);
    p.deck.push(card(4016));
    const done = pick(use(s, 0), 0, 3, 4016, 2);
    expect(done.players[0].field[2]).toMatchObject({
      key: 4016,
      retireAtEnd: true,
    });
  });
  it("4020 Garmore calls both hounds, then moves the actual booster to an open back row", () => {
    const s = board(22),
      p = s.players[0];
    p.deck.push(card(4081), card(4082), card(4081, "extra"));
    p.field[0] = unit(22, "front");
    p.damage[0].up = false;
    ride(s, p, card(4020));
    const first = pick(s, 0, 4081, 3);
    expect(legal(first)).toEqual([
      { kind: "pick", value: 4082 },
      { kind: "skip" },
    ]);
    const second = pick(first, 4082);
    expect(legal(second)).not.toContainEqual({ kind: "pick", value: 3 });
    const both = pick(second, 4);
    expect(power(both, 0, 1)).toBe(info(card(4020)).power);
    const miss = loseBattle(strike(both, 0, true));
    expect(legal(miss)).toEqual([{ kind: "pick", value: 5 }, { kind: "skip" }]);
    const moved = pick(miss, 5, 0).players[0];
    expect(moved.field[3]).toBeNull();
    expect(moved.field[5]).toMatchObject({ key: 4081, rest: false, bonus: 5 });
    expect(moved.damage[0].up).toBe(true);
    const ally = board(22);
    place(ally, ally.players[0], card(4020), 0);
    expect(ally.steps).toHaveLength(0);
  });
  it("4021 Gusion gains Critical after an own retirement", () => {
    const s = board(4009),
      p = s.players[0];
    p.field[0] = unit(4021);
    p.field[2] = unit(3061);
    const done = pick(use(use(s, 2), 0), 0);
    expect(done.players[0].field[0]).toMatchObject({ bonus: 8, critical: 2 });
  });
  it("4022 Badhabh Caar calls the revealed unit and grants Power", () => {
    const s = board(22);
    place(s, s.players[0], card(4022), 0);
    expect(pick(s, 2).players[0].field[2]).toMatchObject({
      id: "d0-15",
      bonus: 5,
    });
  });
  it("4027 Rain pays the back row’s original Power and separates hit and miss rewards", () => {
    const s = board(4027),
      p = s.players[0];
    p.field[0] = unit(22);
    p.field[3] = unit(42);
    p.field[3].bonus = 5;
    const active = use(s);
    expect(legal(active)).toEqual([{ kind: "pick", value: 3 }]);
    const attack = strike(pick(active, 3));
    expect(attack.players[0].field[1]?.bonus).toBe(8);
    const hit = resolveAttack(attack);
    expect(hit.steps).toHaveLength(0);
    expect(pick(check(hit), 3).players[0].field[3]).toMatchObject({
      rest: false,
      bonus: 10,
    });
    const miss = pick(loseBattle(attack), 0);
    expect(legal(miss)).toEqual([{ kind: "pick", value: 3 }]);
    expect(pick(miss, 3).players[0].field[3]).toMatchObject({
      rest: false,
      bonus: 5,
    });
  });
  it("4032 Ant Lion locks only selected Rested units, then Rests all the others", () => {
    const s = board(4032),
      [p, q] = s.players;
    approvedHook(s, "main", 0, 1, p.field[1]!);
    expect(p.soul).toHaveLength(7);
    expect(p.field[1]!.bonus).toBe(0);
    q.field[0] = unit(42);
    q.field[2] = unit(22);
    q.field[3] = unit(42, "rear");
    q.field[2].rest = q.field[3].rest = true;
    const paid = pick(use(s), 0, 0, 0, 0);
    expect(legal(paid)).not.toContainEqual({ kind: "pick", value: 0 });
    const x = skip(pick(paid, 3));
    expect(x.players[0].field[1]?.bonus).toBe(3);
    expect(x.players[1].field[0]?.rest).toBe(true);
    expect(x.players[1].field[2]?.frozen).toBeFalsy();
    expect(x.players[1].field[3]?.frozen).toBe(true);
  });
  it("4033 Vesper rests the called unit and an opposing Ally in that column", () => {
    const s = board(22);
    s.players[1].field[3] = unit(42);
    place(s, s.players[0], card(4033), 2);
    const done = pick(s, 0, 0, 0, 3);
    expect(done.players[0].field[0]?.rest).toBe(true);
    expect(done.players[1].field[3]?.rest).toBe(true);
  });
  it("4040 Shubiela vents two for two as Persona", () => {
    const done = pick(resolveAttack(strike(board(4040))), 0, 0);
    expect(done.players[0].hand).toHaveLength(6);
    expect(done.players[0].soul).toHaveLength(4);
  });
  it.each([4054, 4070])("%i grants the correct conditional bonus", (key) => {
    const s = board(key);
    s.players[1].field[0] = unit(22);
    if (key === 4070) retire(s, s.players[1], 0);
    const done = pick(resolveAttack(strike(s)), 1);
    expect(done.players[0].field[1]?.bonus).toBe(5);
  });
});
