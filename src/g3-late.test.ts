import { expect, it } from "vitest";
import { apply, legal, ready, start } from "./game";
import { project } from "../server/projection";
import {
  hook,
  choices,
  resolve,
  activate,
  mainMoves,
  previewAttack,
} from "./approved-late";
import { approvedIntercept } from "./approved-passive";
import { duringAttack } from "./approved-passive-power";
import type { Move } from "./game";
import { info } from "./cards";
import { publicReveals } from "./reveals";
import { resolveReview } from "./review-effects";

function setup(key: number) {
  let id = 0;
  const card = (key: number) => ({ key, id: "late-" + ++id });
  const unit = (key: number, rest = false) => ({ ...ready(card(key)), rest });
  const s = start("Royal Paladin", 121, 0);
  s.phase = "battle";
  s.turn = 9;
  s.steps = [];
  const [p, q] = s.players;
  for (const player of s.players) {
    player.approvedSet = player.roundTwo = player.personaSet = true;
    player.damage = [1, 2, 3].map(() => ({ ...card(42), up: true }));
    player.field = [null, unit(1), null, null, null, null];
    player.hand = [card(42)];
    player.deck = [card(42), card(42), card(42), card(42), card(42)];
    player.soul = [card(42)];
    player.drop = [];
  }
  const v = (p.field[1] = unit(key));
  const fire = (kind: string) => hook(s, kind, 0, 1, v);
  function attack() {
    s.attack = {
      from: 1,
      to: 1,
      drive: 2,
      boost: false,
      damage: 0,
      blocked: false,
      guards: [],
      shield: 0,
    };
    fire("attack");
    return s.attack;
  }
  function pick(...values: (number | "skip")[]) {
    for (const value of values) {
      const e = s.steps.shift();
      if (e?.kind !== "effect")
        throw Error("No effect for " + key + " " + String(value));
      expect(choices(s, e), e.approved?.op).toContainEqual(
        value === "skip" ? { kind: "skip" } : { kind: "pick", value },
      );
      resolve(s, e, value === "skip" ? undefined : value);
    }
  }
  function act() {
    const moves: Move[] = [];
    mainMoves(s, moves);
    const action = moves.find((m) => m.kind === "skill" && m.slot === 1);
    if (action?.kind !== "skill") throw Error("Missing ACT for " + key);
    activate(s, action, v);
  }
  return { s, p, q, v, card, unit, fire, attack, pick, act };
}
it("Mandala searches without requiring an Ally, pays both costs and reveals its copy", () => {
  const { s, p, card, fire, pick } = setup(5001);
  p.deck.push(card(5001));
  fire("placement");
  pick(0, 0, 5);
  expect(p.soul).toHaveLength(0);
  expect(p.damage[0].up).toBe(false);
  expect(p.hand.at(-1)?.key).toBe(5001);
  expect(publicReveals.get(s)).toHaveLength(1);
});
it("Majesty finds and absorbs the missing Blaster, without consuming the attack limit on ride", () => {
  const { p, card, fire, pick, attack } = setup(5002);
  p.soul = [card(2)];
  p.deck.push(card(4024));
  fire("placement");
  pick(0, 0, 5, 0);
  expect(p.field[0]?.key).toBe(4024);
  const battle = attack();
  pick(2, 1, 0);
  expect(battle.attackBonus).toBe(5);
  expect(p.soul.map((x) => x.key)).toEqual([2, 4024]);
});
it("Phantom Blaster Overlord grants drive without retirement", () => {
  const { p, card, attack, pick, s } = setup(5004);
  p.soul = [card(4001)];
  p.hand = [card(5004)];
  const battle = attack();
  pick(0, 1, 0);
  expect(battle).toMatchObject({
    drive: 3,
    attackBonus: 10,
    approvedData: { critical: 1 },
  });
  expect(s.steps).toHaveLength(0);
});
it("The End puts Overlord in Soul and can Stand after a miss, retaining twin drive", () => {
  const { p, v, card, fire, pick, attack, s } = setup(5005);
  p.hand = [card(4), card(5005)];
  fire("placement");
  pick(0);
  expect(p.hand).toHaveLength(2);
  attack();
  v.rest = true;
  fire("miss");
  fire("close");
  pick(0, 1, 0);
  expect(v).toMatchObject({ rest: false, bonus: 5, critical: 2 });
  expect(v.singleDrive).toBeFalsy();
  fire("close");
  expect(s.steps).toHaveLength(0);
});
it.each([18, 22])(
  "Beauty stands the twin at %i and its column only at 22",
  (n) => {
    const { p, v, card, unit, fire, pick, attack } = setup(5006);
    p.deck.push(card(5006));
    fire("placement");
    pick(0, 5, 2);
    p.field[2]!.rest = true;
    p.field[5] = unit(42, true);
    v.bonus = n - info(v).power;
    attack();
    pick(0, 2);
    expect(p.field[2]).toMatchObject({ rest: false, bonus: n === 22 ? 5 : 0 });
    expect(p.field[5]?.rest).toBe(n !== 22);
  },
);
it("Beelzebub builds Soul, then awards the concentrated bonus at ten", () => {
  const { p, card, unit, fire, attack, pick } = setup(5007);
  p.soul = Array.from({ length: 8 }, () => card(42));
  p.field[2] = unit(1);
  fire("main");
  pick(0);
  expect(p.soul).toHaveLength(10);
  expect(p.hand).toHaveLength(1);
  attack();
  pick(0, 1, 2);
  expect(p.field[2]).toMatchObject({ bonus: 10, critical: 2 });
});
it("Rose's hand call draws, and her grade zero deck call unlocks a separate grant", () => {
  const { p, unit, card, fire, attack, pick } = setup(5009);
  p.hand = [card(46), card(5009)];
  p.field[0] = unit(41);
  fire("placement");
  pick(0, 2);
  expect(p.hand).toHaveLength(2);
  p.deck.push(card(46));
  attack();
  fire("hit");
  pick(0, 0, 4, 3, "skip", 0);
  expect(p.field[0]?.bonus).toBe(5);
  expect(p.field[2]?.bonus).toBe(3);
});
it("Kurama exchanges a Rested front Ally for a new copy until end of turn", () => {
  const { p, unit, card, attack, fire, pick } = setup(5027);
  p.soul.push(card(42));
  const old = (p.field[0] = unit(42, true));
  attack();
  fire("close");
  pick(0, 1, 0, 0, 0, 1);
  expect(p.field[0]).toMatchObject({ rest: false, bonus: 3 });
  expect(p.field[0]?.id).not.toBe(old.id);
  fire("end");
  expect(p.field[0]).toBeNull();
});
it("Skull Face trades a revived Rested Ally for a missed-attack retirement and draw", () => {
  const { p, q, unit, card, fire, attack, pick } = setup(5036);
  p.drop.push(card(42));
  q.field[0] = unit(42);
  fire("placement");
  pick(0, 2);
  expect(p.field[2]?.rest).toBe(true);
  const battle = attack();
  pick(2);
  expect(battle.attackBonus).toBe(5);
  fire("miss");
  pick(0);
  expect(q.field[0]).toBeNull();
  expect(p.hand).toHaveLength(2);
});
it("Perfect Raizer absorbs two allies and stands a full column with three distinct names", () => {
  const { p, unit, card, fire, pick, attack } = setup(6001);
  p.soul = [card(6001), card(6017)];
  p.field[0] = unit(6003);
  p.field[2] = unit(32);
  p.deck.push(card(6017));
  fire("placement");
  pick(0, 2, 5, 0);
  p.field[0]!.rest = true;
  p.field[3] = unit(42, true);
  attack();
  pick(0, 0);
  expect(p.field[0]?.rest).toBe(false);
  expect(p.field[3]?.rest).toBe(false);
});
it("Zanbaku can recover an Arrester when the opponent declines to discard", () => {
  const { p, s, unit, q, pick } = setup(6002);
  p.field[0] = unit(6027);
  p.field[2] = unit(6028);
  s.active = 1;
  hook(s, "rideStart", 1, 1, q.field[1]!);
  pick("skip", 0);
  expect(s.rideLocked).toBe(true);
  expect(p.hand.at(-1)?.key).toBe(6027);
});
it("Golden Beast Tamer can consume a rested Ally but may not call the same copy", () => {
  const { p, s, unit, card, pick, attack } = setup(6004);
  p.field[0] = unit(42, true);
  p.soul = [card(3027)];
  p.hand = [];
  attack();
  pick(0, 0);
  const e = s.steps[0];
  if (e.kind !== "effect") throw Error("No soul call");
  expect(choices(s, e)).not.toContainEqual({ kind: "pick", value: 1 });
  pick(0, 0);
  expect(p.field[0]?.bonus).toBe(5);
});
it("Machining Stag Beetle calls two as Rest from Soul, then stands them and draws", () => {
  const { p, v, card, fire, pick, act } = setup(6005);
  p.soul = [card(6029), card(6030)];
  fire("placement");
  pick(0, 0, 0, 2, "skip");
  expect(v.bonus).toBe(info(p.field[0]!).power + info(p.field[2]!).power);
  act();
  pick(0, 0, 0, 2);
  expect(p.hand).toHaveLength(1);
  expect(p.field[2]?.rest).toBe(false);
});
it("Pacifica rewards her own reveal and requires different names", () => {
  const { p, card, fire, attack, pick, act } = setup(7001);
  p.hand = [card(7001)];
  act();
  pick(0, 1);
  p.soul.push(card(42), card(42));
  p.deck.push(card(41));
  attack();
  fire("hit");
  pick(0, 1, 0, 0, 0, 0, 1, 0, 3, 2);
  expect([p.field[0]?.bonus, p.field[2]?.bonus]).toEqual([5, 5]);
});
it("Riviere searches on the ride over Super Idol", () => {
  const { s, p, v, card, pick } = setup(7002);
  p.deck.push(card(7002));
  hook(s, "placement", 0, 1, v, card(7011));
  pick(5);
  expect(p.hand.at(-1)?.key).toBe(7002);
});
it("Lena recalls three allies and redeploys two distinct names then draws", () => {
  const { p, v, fire, unit, pick } = setup(7003);
  p.field[0] = unit(42);
  p.field[2] = unit(41);
  p.field[3] = unit(46);
  fire("placement");
  pick(0, 2, 3, 1, 0, 1, 2);
  expect(v.bonus).toBe(10);
  expect(p.hand).toHaveLength(3);
});
it("Raindear draws only after a unique lineup is called", () => {
  const { s, p, card, unit, pick } = setup(7016);
  p.field[2] = unit(41);
  hook(s, "drive", 0, -1, card(1));
  pick(2, 0, 2);
  expect(p.field[2]?.bonus).toBe(5);
  expect(p.hand).toHaveLength(2);
});
it("Hurricane keeps a Soul reserve and grants the called Ally +5,000", () => {
  const { p, card, pick, fire } = setup(5008);
  p.soul = Array.from({ length: 9 }, () => card(41));
  fire("placement");
  pick(2, 0, 1, 0, 0);
  expect(p.soul).toHaveLength(8);
  expect(p.field[0]?.bonus).toBe(5);
});
it("Euryale's low Soul peek leaves the card in place and activates its own bonus", () => {
  const { v, p, q, fire, pick } = setup(5019),
    top = p.deck.at(-1);
  fire("placement");
  pick(1);
  expect(v.bonus).toBe(3);
  expect(p.deck.at(-1)).toBe(top);
  expect(q.hiddenBind).toBeUndefined();
});
it("Laurel counts other Allies only when attacking a Persona", () => {
  const { s, p, unit } = setup(5021);
  p.field[0] = unit(41);
  p.field[2] = unit(42);
  expect(previewAttack(s, 1, 1, false)).toBe(3);
  expect(previewAttack(s, 1, 0, false)).toBe(0);
  p.field[3] = unit(41);
  p.field[4] = unit(42);
  expect(previewAttack(s, 1, 1, false)).toBe(5);
});
it("Gene can call one low-grade unit as Rest, with no Stand payment", () => {
  const { s, p, unit, pick, attack } = setup(1);
  p.field[2] = unit(5022);
  attack().from = 2;
  hook(s, "hit", 0, 2, p.field[2]);
  pick(1, 1, 0);
  expect(p.field[0]).toMatchObject({ key: 42, rest: true });
  expect(s.steps).toHaveLength(0);
});
it("Behemoth can stand two separate Allies as Persona", () => {
  const { p, unit, fire, pick, attack } = setup(5023);
  p.field[0] = unit(41, true);
  p.field[2] = unit(41, true);
  attack();
  fire("hit");
  pick(0, 1, 0, 2);
  expect(p.field[0].rest || p.field[2].rest).toBe(false);
});
it("Voidgelga can grant another Ally +3,000 instead of calling", () => {
  const { p, unit, fire, pick } = setup(5028);
  p.field[2] = unit(41);
  fire("placement");
  pick(0, "skip", 2);
  expect(p.field[2].bonus).toBe(3);
});
it("Bairon gives and receives separate bonuses", () => {
  const { s, p, unit, pick, attack } = setup(1);
  p.field[2] = unit(5063);
  p.field[0] = unit(41);
  hook(s, "placement", 0, 0, p.field[0]);
  hook(s, "placement", 0, 0, p.field[0]);
  expect(p.field[2].bonus).toBe(3);
  attack().from = 2;
  hook(s, "hit", 0, 2, p.field[2]);
  pick(0);
  expect(p.field[0].bonus).toBe(3);
});
it("Top Gun unlocks Stand on the third Rest and caps growth at six", () => {
  const { s, p, unit, pick, v } = setup(5073);
  p.field[3] = unit(41, true);
  for (let i = 0; i < 7; i++) hook(s, "rest", 0, 3, p.field[3]);
  expect(v.bonus).toBe(6);
  pick(0, 3);
  expect(p.field[3].rest).toBe(false);
});
it("Imperial Daughter arranges the top and absorbs a remaining Ally", () => {
  const { p, unit, pick, act } = setup(6006);
  p.field[0] = unit(41);
  act();
  pick(1, 0);
  expect(p.field[0]).toBeNull();
  expect(p.soul.at(-1)?.key).toBe(41);
  expect(p.hand).toHaveLength(2);
});
it("Splendor prevents intercept while attacking and gains only for an Ally advantage", () => {
  const { s, p, q, unit, attack } = setup(6008);
  q.field[0] = unit(41);
  attack();
  expect(approvedIntercept(s, 0)).toBe(false);
  expect(duringAttack(s, 1, false, 1)).toBe(0);
  p.field[0] = unit(41);
  p.field[2] = unit(41);
  expect(duringAttack(s, 1, false, 1)).toBe(3);
});
it("MUSASHI requires paired guard with an advantage of two", () => {
  const { p, unit, attack } = setup(6010);
  p.field[0] = unit(41);
  p.field[2] = unit(41);
  expect(attack()).toMatchObject({
    attackBonus: 5,
    approvedData: { pairGuard: true },
  });
});
it("Savage King pays Vent and retires another grade two to gain +10,000", () => {
  const { s, p, unit, pick } = setup(1);
  p.field[0] = unit(6015);
  p.field[2] = unit(41);
  const moves: Move[] = [];
  mainMoves(s, moves);
  const m = moves[0];
  if (m.kind !== "skill") throw Error("No skill");
  activate(s, m, p.field[0]);
  pick(0, 2);
  expect(p.field[0].bonus).toBe(10);
});
it("Flores returns another Ally and improves Ceram's next attack", () => {
  const { s, p, unit, fire, pick, attack } = setup(7009);
  p.field[0] = unit(7008);
  p.field[2] = unit(41);
  expect(previewAttack(s, 0, 1, false)).toBe(3);
  attack();
  fire("hit");
  pick(0, 2);
  expect(p.hand.at(-1)?.key).toBe(41);
  expect(previewAttack(s, 0, 1, false)).toBe(5);
});
it("Carine shares a single by-name usage between placement and bounce", () => {
  const { s, p, unit, pick } = setup(1);
  p.field[0] = unit(7017);
  hook(s, "placement", 0, 0, p.field[0]);
  pick(1);
  expect(p.soul).toHaveLength(2);
  hook(s, "bounce", 0, 2, unit(7017));
  expect(s.steps).toHaveLength(0);
});
it("the late-set bosses have no on-place, on-attack, on-hit or ACT options as Allies", () => {
  for (const key of [
    5001, 5002, 5004, 5005, 5006, 5007, 5009, 5027, 5036, 6001, 6002, 6004,
    6005, 6006, 7001, 7002, 7003, 7016,
  ]) {
    const { s, p, unit, card, attack } = setup(1);
    const ally = (p.field[2] = unit(key));
    ally.approvedData = { origin: "hand" };
    p.field[0] = unit(key, true);
    p.soul = Array.from({ length: 10 }, () => card(6001));
    p.hand.push(card(key), card(4));
    ally.bonus = 20;
    hook(s, "placement", 0, 2, ally);
    const moves: Move[] = [];
    mainMoves(s, moves);
    expect(moves, key.toString()).toHaveLength(0);
    attack().from = 2;
    for (const kind of ["attack", "hit", "close"]) hook(s, kind, 0, 2, ally);
    expect(s.steps, key.toString()).toHaveLength(0);
  }
});
it("actual boosted Beauty attack uses the continuous +4,000 before testing its threshold", () => {
  const { s, p, unit } = setup(5006);
  p.field[0] = unit(5006, true);
  p.field[3] = unit(42, true);
  p.field[4] = unit(42);
  p.field[1]!.bonus = 22 - info(p.field[1]!).power - info(p.field[4]).power - 4;
  let state = apply(s, { kind: "strike", from: 1, to: 1, boost: true });
  for (const value of [0, 0]) {
    const pick = { kind: "pick" as const, value };
    expect(legal(state)).toContainEqual(pick);
    state = apply(state, pick);
  }
  expect(state.players[0].field[0]).toMatchObject({ rest: false, bonus: 5 });
  expect(state.players[0].field[3]?.rest).toBe(false);
});
it("Euryale's peek is only identified to its owner in the network projection", () => {
  const { s, p, card, fire } = setup(5019);
  p.deck.push(card(5004));
  fire("placement");
  expect(JSON.stringify(project(s, 0))).toContain(info(p.deck.at(-1)!).name);
  expect(JSON.stringify(project(s, 1))).not.toContain(
    info(p.deck.at(-1)!).name,
  );
});
it("Beelzebub cannot choose another unit in the same column for the split bonus", () => {
  const { p, s, unit, card, pick, attack } = setup(5007);
  p.soul = Array.from({ length: 6 }, () => card(42));
  p.field[0] = unit(41);
  p.field[2] = unit(41);
  p.field[3] = unit(41);
  attack();
  pick(0, 0);
  expect(legal(s)).not.toContainEqual({ kind: "pick", value: 3 });
  pick(2);
  expect([p.field[0].bonus, p.field[2].bonus]).toEqual([5, 5]);
});
it("Riviere's miss route reserves a ride copy and shares its turn limit after riding", () => {
  const { s, p, card, fire, pick, attack } = setup(7002);
  p.hand = [card(7002), card(41), card(41)];
  attack();
  fire("close");
  expect(legal(s)).not.toContainEqual({ kind: "pick", value: 0 });
  pick(1, 1, 0);
  expect(p.field[1]?.singleDrive).toBe(true);
  p.hand = [card(7002), card(41), card(41)];
  hook(s, "close", 0, 1, p.field[1]!);
  expect(s.steps).toHaveLength(0);
});
it.each([true, false])(
  "Skull Face waits for Gancelot's replacement before drawing, rescue=%s",
  (rescue) => {
    const { s, p, q, unit, pick, attack, fire } = setup(5036);
    p.field[0] = unit(41, true);
    q.field[1] = unit(10);
    q.field[2] = unit(2);
    attack();
    pick(0);
    fire("miss");
    pick(2);
    expect(p.hand).toHaveLength(1);
    const e = s.steps.shift();
    if (e?.kind !== "effect" || e.review !== "rescue")
      throw Error("Gancelot replacement not queued");
    resolveReview(s, e, rescue ? 0 : undefined);
    expect(p.hand).toHaveLength(rescue ? 1 : 2);
  },
);
