import { describe, expect, it } from "vitest";
import {
  apply,
  actor,
  legal,
  place,
  ready,
  ride,
  start,
  type State,
} from "./game";
import { skillsFor } from "./cards";
import { routePosition } from "./routes";
import { compareBattle, offense } from "./battle";
import { approvedHook } from "./approved";
import { mainMoves } from "./approved-middle";

const card = (key: number, id = String(key)) => ({ key, id });
const unit = (key: number, id = String(key)) => ready(card(key, id));
function setup(key: number) {
  const s = start("Royal Paladin", 17, 0);
  s.turn = 5;
  s.phase = "main";
  for (const [i, p] of s.players.entries()) {
    p.approvedSet = p.roundTwo = true;
    p.personaSet = false;
    p.field = [null, unit(i === 0 ? key : 22, `v${i}`), null, null, null, null];
    p.hand = [card(22, "h" + i), card(23, "j" + i)];
    p.deck = Array.from({ length: 16 }, (_, j) => card(23, `d${i}-${j}`));
    p.damage = Array.from({ length: 4 }, (_, j) => ({
      ...card(23, `f${i}-${j}`),
      up: true,
    }));
    p.soul = Array.from({ length: 6 }, (_, j) => card(23, `s${i}-${j}`));
  }
  return s;
}
function pick(s: State, ...values: number[]) {
  for (const value of values) s = apply(s, { kind: "pick", value });
  return s;
}
function act(s: State, slot = 1, target = -1) {
  return legal(s).find(
    (m) =>
      m.kind === "skill" &&
      m.effect === "approved" &&
      m.slot === slot &&
      m.target === target,
  );
}
function use(s: State, slot = 1, target = -1) {
  return apply(s, act(s, slot, target)!);
}
function strike(s: State, from = 1, boost = false) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to: 1, boost });
}
function check(s: State) {
  return apply(apply(s, { kind: "reveal" }), { kind: "collect" });
}
function pass(s: State) {
  return apply(s, { kind: "pass" });
}
describe("BT03 approved abilities", () => {
  it("charges Amon first, defender chooses their own retirement and the critical lasts only that turn", () => {
    const s = setup(3002),
      [p, q] = s.players;
    p.soul.push(card(3037), card(3012), card(3016));
    p.field[0] = unit(3037);
    p.field[2] = unit(3012);
    q.field[0] = unit(42);
    q.field[2] = unit(43);
    let x = pick(use(s), 1, 0);
    expect(x.players[0].field[2]?.bonus).toBe(3);
    expect(actor(x)).toBe(1);
    x = pick(x, 2);
    expect(x.players[0].soul).toHaveLength(10);
    expect(x.players[1].drop.at(-1)?.key).toBe(43);
    expect(x.players[0].field[1]?.critical).toBe(2);
    expect(act(x)).toBeUndefined();
  });
  it("Stil Vampir performs the temporary ride, opponent chooses a Soul card at end", () => {
    const s = setup(3001);
    s.players[1].field[0] = unit(23, "forced");
    const x = pick(use(s), 0, 1, 2, 0, 0, 0, 0, 0, 0, 0);
    expect(x.players[0].soul).toHaveLength(0);
    expect(x.players[1].field[1]?.id).toBe("forced");
    const ended = apply(strikeEnd(x), { kind: "end" });
    expect(actor(ended)).toBe(1);
    expect(pick(ended, 6).players[1].field[1]?.id).toBe("v1");
  });
  it("Alice waits for the damage, on a miss she must Vent before entering Soul", () => {
    const s = setup(3013);
    s.players[0].field[0] = unit(3003, "alice");
    s.players[1].field[1] = unit(42);
    const hit = pass(strike(s, 0));
    expect(hit.phase).toBe("damage");
    expect(hit.steps).toHaveLength(0);
    const success = pick(check(hit), 0);
    expect(success.players[0].field[0]).toBeNull();
    expect(success.steps[0]).toMatchObject({ mode: "soulPick" });
    const guard = apply(strike(s, 0), { kind: "guard", id: "h1" });
    const payment = pick(pass(guard), 0);
    expect(payment.steps[0]).toMatchObject({ mode: "vent", optional: false });
    expect(payment.players[0].field[0]?.key).toBe(3003);
    const done = pick(payment, 0, 0, 2);
    expect(done.players[0].field[2]?.approvedData?.origin).toBe("soul");
    expect(done.players[0].soul.at(-1)?.id).toBe("alice");
  });
  it("Robert's two ACTs have separate limits and costs", () => {
    const s = setup(3013);
    s.players[1].field[0] = unit(42);
    const x = pick(use(s), 0);
    expect(act(x)).toBeUndefined();
    const y = pick(use(x, 1, -2), 0, 1, 0, 0, 0, 0);
    expect(y.players[1].field[0]).toBeNull();
    expect(y.players[1].soul).toHaveLength(7);
    expect(act(y, 1, -2)).toBeUndefined();
  });
  it("Tsukuyomi arranges exactly two cards on top and orders the rest", () => {
    const s = setup(3006);
    const p = s.players[0];
    p.soul.push(card(3039), card(3073), card(3007));
    const x = pick(use(s), 0, 1, 0, 2, 0, 1, 2, 2);
    expect(
      x.players[0].deck
        .slice(-2)
        .reverse()
        .map((c) => c.id),
    ).toEqual(["d0-11", "d0-13"]);
    expect(x.players[0].deck.slice(0, 3).map((c) => c.id)).toEqual([
      "d0-9",
      "d0-10",
      "d0-12",
    ]);
    expect(x.steps).toHaveLength(0);
  });
  it("Godhawk rides from the top five and locks the normal ride for this phase only", () => {
    const s = setup(3039),
      p = s.players[0];
    p.deck.push(card(3073, "crescent"));
    s.phase = "ride";
    approvedHook(s, "rideStart", 0, 1, p.field[1]!);
    const x = pick(s, 0, 0, 0, 0, 0);
    expect(x.players[0].field[1]?.key).toBe(3073);
    expect(x.players[0].hand).toHaveLength(2);
    expect(legal(x)).toEqual([{ kind: "main" }]);
  });
  it("Daiyusha checks Power before Boost and offers a drive only at 24k", () => {
    const s = setup(3020),
      p = s.players[0];
    p.field[4] = unit(42);
    p.field[1]!.bonus = 14;
    const x = strike(s, 1, true);
    expect(compareBattle(x).critical).toBe(2);
    expect(pick(x, 0).attack?.drive).toBe(3);
    p.field[1]!.bonus = 0;
    const y = strike(s, 1, true);
    expect(compareBattle(y).critical).toBe(1);
    expect(y.steps).toHaveLength(0);
  });
  it("Doreen receives one bonus per Essence and Death Army Lady and Guy Stand on a G3 reveal", () => {
    const s = setup(3022),
      p = s.players[0];
    p.field[0] = unit(3041);
    p.field[3] = unit(3042);
    p.field[5] = unit(3012);
    p.field[0].rest = p.field[3].rest = true;
    p.deck.splice(-3, 1, card(3002));
    const x = apply(pass(strike(s)), { kind: "reveal" });
    expect(x.players[0].field[5]?.bonus).toBe(6);
    expect(x.players[0].field[0]).toMatchObject({ rest: false, bonus: 6 });
    expect(x.players[0].field[3]?.rest).toBe(false);
  });
  it("Alice on Persona calls a Workeroid, not an arbitrary Pale Moon card", () => {
    const s = setup(3001),
      p = s.players[0];
    p.soul = [card(3029), card(6021), card(5081)];
    ride(s, p, card(3003));
    expect(legal(s)).toEqual([
      { kind: "pick", value: 1 },
      { kind: "pick", value: 2 },
      { kind: "skip" },
    ]);
    const x = pick(s, 1, 2);
    expect(x.players[0].field[2]?.bonus).toBeGreaterThanOrEqual(5);
  });
  it("The second retirement gives one Counter Flip, not another after the third", () => {
    const s = setup(3058),
      p = s.players[0];
    p.field[0] = unit(3061, "a");
    p.field[2] = unit(3061, "b");
    p.field[3] = unit(3061, "c");
    p.damage[0].up = p.damage[1].up = false;
    const next = use(use(s, 0), 2);
    expect(next.steps[0]).toMatchObject({ mode: "counter" });
    const last = use(pick(next, 0), 3);
    expect(last.steps).toHaveLength(0);
    expect(last.players[0].field[1]?.bonus).toBe(9);
  });
  it("Edel Rose's search is stable under deck reorder and resolves the chosen copy", () => {
    const s = setup(3009),
      p = s.players[0];
    p.hand = [card(3009, "hand")];
    p.deck.push(card(3022, "z"), card(3022, "a"));
    const x = use(s, -1, 0);
    p.deck.reverse();
    expect(legal(x)).toEqual(legal(use(s, -1, 0)));
    const y = apply(x, { kind: "pick", value: 3022, copy: "z" });
    expect(y.players[0].hand).toEqual([card(3022, "z")]);
  });
});
function strikeEnd(s: State) {
  return apply(s, { kind: "battle" });
}
describe("BT04 approved abilities", () => {
  it("Phantom Blaster costs three real Allies. Blaster Dark in Soul upgrades the opponent's retirement and Zappbau/Grim Reaper trigger once", () => {
    const s = setup(4001),
      [p, q] = s.players;
    p.soul.push(card(4024));
    for (const i of [0, 2, 4]) q.field[i] = unit(22, "op" + i);
    p.field[0] = unit(4049);
    p.field[2] = unit(4050);
    p.field[5] = unit(4050, "grim2");
    const cost = pick(use(s), 0, 1, 5, 0, 2);
    expect(actor(cost)).toBe(1);
    expect(cost.players[0].field[1]).toMatchObject({ critical: 2, bonus: 15 });
    expect(cost.players[0].hand).toHaveLength(3);
    const done = pick(cost, 2, 4, 0);
    expect(done.players[1].drop).toHaveLength(3);
    expect(act(done)).toBeUndefined();
  });
  it("Nemain shares its once limit across both abilities and other copies", () => {
    const s = setup(4001),
      p = s.players[0];
    p.field[0] = unit(4003);
    place(s, p, card(4003, "new"), 2, "hand");
    const paid = pick(s, 0, 0);
    expect(act(paid, 0)).toBeUndefined();
    expect(act(paid, 2)).toBeUndefined();
    const skip = apply(s, { kind: "skip" });
    expect(act(skip, 0)).toBeDefined();
    const rested = use(skip, 0);
    expect(rested.players[0].field[0]?.rest).toBe(true);
    expect(act(rested, 2)).toBeUndefined();
  });
  it("Stern and boosted Dancing Wolf only pay on hit, bonus from Blaukluger stacks with Stand", () => {
    const s = routePosition(2);
    for (const p of s.players) {
      p.approvedSet = true;
      p.personaSet = false;
    }
    const battle = strike(s, 1, true);
    expect(compareBattle(battle).attack).toBe(19);
    const blocked = check(
      check(
        pass(
          apply(
            apply(battle, {
              kind: "guard",
              id: "" + battle.players[1].hand[0].id,
            }),
            { kind: "guard", id: battle.players[1].hand[1].id },
          ),
        ),
      ),
    );
    expect(blocked.battles?.at(-1)?.outcome).toBe("Blocked");
    expect(blocked.steps).toHaveLength(0);
    const hit = check(check(pass(battle)));
    const done = pick(hit, 1, 0, 0, 0),
      p = done.players[0];
    expect(p.field[1]).toMatchObject({ rest: false, singleDrive: true });
    expect(p.field[4]).toMatchObject({ rest: false, bonus: 8 });
    expect(offense(done, 1, true)).toBe(27);
  });
  it("Giraffa freezes distinct units and retires a chosen one after hitting", () => {
    const s = setup(4005),
      [p, q] = s.players;
    p.field[0] = unit(23);
    q.field[0] = unit(42);
    q.field[2] = unit(23);
    q.field[5] = unit(42, "other");
    q.field[1] = unit(42);
    const paid = pick(strike(s), 0, 0, 2);
    expect(legal(paid)).not.toContainEqual({ kind: "pick", value: 2 });
    const x = check(check(pass(pick(paid, 0))));
    expect(legal(x)).not.toContainEqual({ kind: "pick", value: 5 });
    expect(pick(x, 2).players[1].field[0]).toMatchObject({
      frozen: true,
      rest: true,
    });
  });
  it("Macha may use hand instead of deck but only in her column", () => {
    const s = setup(4001),
      p = s.players[0];
    p.hand = [card(42, "ally")];
    place(s, p, card(4002), 0, "hand");
    const x = pick(s, 1, 0, 0);
    expect(legal(x)).toEqual([
      { kind: "pick", value: 0 },
      { kind: "pick", value: 3 },
    ]);
    expect(pick(x, 3).players[0].hand).toHaveLength(1);
  });
  it("Fullbau searches or draws on an unsuccessful search", () => {
    const s = setup(4026),
      p = s.players[0];
    p.deck.push(card(4024, "dark"));
    ride(s, p, card(4048));
    expect(pick(s, 4024).players[0].hand.at(-1)?.key).toBe(4024);
    expect(apply(s, { kind: "skip" }).players[0].hand).toHaveLength(3);
  });
  it("Glory Maker only locks grade two guards after payment", () => {
    const s = setup(4004),
      p = s.players[0],
      q = s.players[1];
    p.soul.push(card(4056));
    p.field[4] = unit(4057);
    q.hand = [card(22, "grade2"), card(42, "grade1")];
    p.field[1]!.bonus = 5;
    const declared = strike(s, 1, true);
    expect(declared.steps[0]).toMatchObject({ mode: "flip", key: 4057 });
    expect(legal(apply(declared, { kind: "skip" }))).toContainEqual({
      kind: "guard",
      id: "grade2",
    });
    expect(legal(pick(declared, 0))).not.toContainEqual({
      kind: "guard",
      id: "grade2",
    });
  });
  it("all BT03/04 ACT rows expose an executable choice in their zones", () => {
    for (const key of [
      ...Array.from({ length: 82 }, (_, j) => 3001 + j),
      ...Array.from({ length: 82 }, (_, j) => 4001 + j),
    ]) {
      for (const zone of ["Hand", "Persona", "Ally"]) {
        const entries = skillsFor(card(key), true, true, false).filter(
          (skill) =>
            skill.timing === "ACT" &&
            (skill.zone === zone ||
              (skill.zone === "Field" && zone !== "Hand")),
        );
        const s = setup(zone === "Persona" ? key : 22),
          p = s.players[0];
        if (zone === "Hand") p.hand = [card(key)];
        for (const j of [0, 2, 3]) p.field[j] = unit(23, "a" + j);
        if (zone === "Ally") p.field[0] = unit(key);
        if (key === 3001) s.players[1].field[0] = unit(23);
        const moves: ReturnType<typeof legal> = [];
        mainMoves(s, moves);
        const slot = zone === "Hand" ? -1 : zone === "Ally" ? 0 : 1;
        const actions = moves.filter(
          (m) => m.kind === "skill" && m.slot === slot,
        );
        expect(actions, key + " " + zone).toHaveLength(entries.length);
        for (const action of actions) {
          let after = apply(s, action);
          for (let step = 0; step < 24 && after.steps.length; step++) {
            const legalChoices = legal(after);
            expect(legalChoices.length, key + " " + zone).toBeGreaterThan(0);
            after = apply(after, legalChoices[0]);
          }
          expect(after.steps, key + " " + zone).toHaveLength(0);
        }
      }
    }
  });
});
