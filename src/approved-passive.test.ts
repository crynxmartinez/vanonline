import { describe, expect, it } from "vitest";
import { apply, legal, ready, start, type State } from "./game";
import { info, teams } from "./cards";
import {
  compareBattle,
  power,
  previewBattle,
  shieldLines,
  support,
} from "./battle";

let serial = 0;
const card = (key: number) => ({ key, id: "test-" + ++serial });
const unit = (key: number) => ready(card(key));
function board(key = 21) {
  const s = start(teams[0], 735, 0);
  s.turn = 6;
  s.active = 0;
  s.phase = "battle";
  for (const [i, p] of s.players.entries()) {
    p.roundTwo = true;
    p.approvedSet = true;
    p.field = [unit(21), unit(i ? 21 : key), null, null, null, null];
    p.hand = [card(21), card(21), card(21)];
    p.deck = Array.from({ length: 14 }, () => card(21));
    p.soul = [];
    p.damage = [{ ...card(21), up: true }];
  }
  return s;
}
function guardWindow(key = 21, from = 0, boost = false) {
  const s = board();
  s.players[0].field[from] = unit(key);
  s.attack = {
    from,
    to: 1,
    boost,
    drive: 0,
    damage: 0,
    guards: [],
    shield: 0,
    blocked: false,
  };
  s.phase = "guard";
  return s;
}
function guard(s: State, key: number) {
  const c = card(key);
  s.players[1].hand.push(c);
  return apply(s, { kind: "guard", id: c.id });
}
const pick = (s: State, value = 0) => apply(s, { kind: "pick", value });
const pass = (s: State) => apply(s, { kind: "pass" });
const delta = (s: State, i = 1, id: 0 | 1 = 0) =>
  power(s, id, i) - info(s.players[id].field[i]!).power;
describe("approved live continuous rules", () => {
  it("uses distinct Enigman names and limits Perfect Raizer to +12K", () => {
    const s = board(4004),
      p = s.players[0];
    p.soul = [card(4012), card(4012), card(4056)];
    expect(delta(s)).toBe(10);
    p.field[1] = unit(6001);
    p.soul = Array.from({ length: 5 }, () => card(32));
    expect(delta(s)).toBe(12);
    expect(compareBattle(s, { from: 1, to: 1, boost: false }).critical).toBe(2);
    s.active = 1;
    expect(delta(s)).toBe(0);
  });
  it("evaluates column grants without requiring a boost, and tracks the current column", () => {
    const s = board(2),
      p = s.players[0];
    p.field[4] = unit(44);
    expect(delta(s)).toBe(5);
    p.field[3] = p.field[4];
    p.field[4] = null;
    expect(delta(s)).toBe(0);
    p.field[0] = unit(2);
    expect(delta(s, 0)).toBe(5);
  });
  it("uses the current opposing Ally count and ignores the opposing Persona's stand status", () => {
    const s = board(39);
    expect(delta(s)).toBe(0);
    s.players[1].field[0]!.rest = true;
    expect(delta(s)).toBe(5);
    s.players[0].field[1] = unit(3002);
    s.players[0].soul = [card(2), card(21), card(76)];
    expect(delta(s)).toBe(3);
  });
  it("boosts and intercepts from the back only when Gordon is behind Blaster Blade", () => {
    const s = guardWindow(),
      p = s.players[1];
    p.field[3] = unit(2056);
    const canIntercept = () =>
      legal(s).some((m) => m.kind === "intercept" && m.slot === 3);
    expect(canIntercept()).toBe(false);
    p.field[0] = unit(2);
    expect(canIntercept()).toBe(true);
    s.players[0].field[1] = unit(2006);
    expect(canIntercept()).toBe(false);
    s.active = 1;
    s.phase = "battle";
    delete s.attack;
    expect(support(s, 0)).toBe(info(p.field[3]).power);
    p.field[0] = unit(21);
    expect(support(s, 0)).toBe(0);
  });
  it("uses actual boosted Power in the preview and live totals without doubling", () => {
    const s = board(2036),
      p = s.players[0];
    p.field[4] = unit(55);
    p.hand.push(card(23));
    const move = { kind: "strike", from: 1, to: 1, boost: true } as const;
    const expected = info(p.field[1]!).power + info(p.field[4]).power + 3 + 5;
    expect(previewBattle(s, move).attack).toBe(expected);
    const n = apply(s, move);
    expect(compareBattle(n).attack).toBe(expected);
    n.players[0].hand.pop();
    expect(compareBattle(n).attack).toBe(expected - 5);
  });
  it("requires a Vent for Saraqael at declaration and releases Imperial Daughter's obsolete restraint", () => {
    const s = board(3021),
      p = s.players[0];
    const canAttack = () =>
      legal(s).some((m) => m.kind === "strike" && m.from === 1);
    expect(canAttack()).toBe(false);
    p.soul.push(card(23));
    expect(canAttack()).toBe(true);
    const n = pick(apply(s, { kind: "strike", from: 1, to: 1, boost: false }));
    expect(n.players[0].soul).toHaveLength(0);
    expect(n.players[0].drop.at(-1)?.key).toBe(23);
    p.field[1] = unit(6006);
    expect(canAttack()).toBe(true);
  });
});
describe("approved guardian windows", () => {
  it("retains an intercept's shield and sends Panzer Gale to Soul only on Intercept", () => {
    const s = guardWindow(),
      p = s.players[1];
    p.field[0] = unit(2041);
    const n = apply(s, { kind: "intercept", slot: 0 });
    expect(n.attack?.shield).toBe(10);
    expect(shieldLines(n)[0].amount).toBe(10);
    expect(pass(n).players[1].soul.at(-1)?.key).toBe(2041);
    expect(pass(guard(s, 2041)).players[1].drop.at(-1)?.key).toBe(2041);
  });
  it("gives Berger 10K extra only against an unboosted attack", () => {
    for (const boosted of [true, false]) {
      const s = guardWindow(21, 0, boosted);
      s.players[1].field[0] = unit(2060);
      const n = apply(s, { kind: "intercept", slot: 0 });
      expect(n.attack?.shield).toBe(boosted ? 10 : 15);
      expect(shieldLines(n).map((x) => x.amount)).toEqual([boosted ? 10 : 15]);
    }
  });
  it("holds Griffin payment until pass, then pays exactly once for each tier", () => {
    const s = guard(guardWindow(), 6013);
    expect(s.players[1].damage[0].up).toBe(true);
    const n = pick(pass(s));
    expect(n.players[1].damage[0].up).toBe(false);
    expect(n.attack?.shield).toBe(info(card(6013)).guard + 5);
    const done = pick(n);
    expect(done.players[1].hand).toHaveLength(2);
    expect(done.battles?.at(-1)?.shield).toBe(info(card(6013)).guard + 15);
  });
  it("handles an optional guardian destination without duplicate cards", () => {
    const s = pass(guard(guardWindow(), 65));
    const done = pick(s);
    expect(done.players[1].soul.at(-1)?.key).toBe(65);
    expect(done.players[1].drop.some((c) => c.key === 65)).toBe(false);
    const declined = apply(s, { kind: "skip" });
    expect(declined.players[1].drop.at(-1)?.key).toBe(65);
  });
  it("parks delayed guardians in Soul and gives the extra Essence only when eligible", () => {
    const s = guardWindow();
    s.players[1].soul = Array.from({ length: 5 }, () => card(21));
    const done = pass(guard(s, 73));
    expect(done.players[1].soul).toHaveLength(7);
    expect(done.players[1].deck).toHaveLength(13);
  });
});
describe("approved combat conditions", () => {
  it("uses the exact Persona and Soul pairs and removes the former penalties", () => {
    for (const [key, link, amount] of [
      [4001, 4024, 1],
      [4008, 4019, 1],
      [4012, 4056, 1],
      [4016, 4064, 1],
      [4018, 4072, 1],
      [4048, 4026, 2],
      [4056, 4031, 2],
      [4064, 4037, 2],
      [4072, 4039, 2],
      [4077, 4041, 2],
      [5004, 4001, 2],
      [5005, 4, 2],
      [7002, 7011, 1],
      [7011, 7024, 1],
      [7024, 7015, 1],
    ]) {
      const s = board(key);
      expect(delta(s)).toBe(0);
      s.players[0].soul.push(card(link));
      expect(delta(s), info(card(key)).name).toBe(amount);
      s.active = 1;
      expect(delta(s)).toBe(amount);
    }
    for (const key of [
      2001, 3006, 3018, 4043, 4055, 4062, 4071, 4075, 5001, 5009, 6002,
    ]) {
      expect(delta(board(key)), String(key)).toBe(0);
    }
  });
  it("computes same-name and alternate-print conditions without counting the wrong zone", () => {
    const s = board(6017),
      p = s.players[0];
    for (const key of [32, 6020]) {
      p.field[4] = unit(key);
      expect(delta(s)).toBe(5);
    }
    p.field[1] = unit(7031);
    p.field[0] = unit(7030);
    expect(delta(s, 0)).toBe(0);
    p.field[2] = unit(7031);
    expect(delta(s, 0)).toBe(3);
    p.field[1] = unit(4020);
    p.field[0] = unit(4081);
    p.field[2] = unit(4082);
    p.field[4] = unit(4081);
    expect(delta(s, 0)).toBe(2);
    expect(delta(s)).toBe(6);
  });
  it("checks power before Boost for Daisy and the actual defending card for Scorpio", () => {
    const s = guardWindow(21, 1, true),
      p = s.players[0];
    p.field[4] = unit(3081);
    expect(delta(s, 4)).toBe(0);
    p.field[1]!.bonus = 5;
    expect(delta(s, 4)).toBe(5);
    p.field[4] = unit(4066);
    expect(delta(s, 4)).toBe(0);
    s.players[1].field[1]!.rest = true;
    expect(delta(s, 4)).toBe(3);
  });
  it("applies the right amount when a Beast Tamer is called and prevents stale origin bonuses", () => {
    const s = guardWindow(3028, 0, true),
      p = s.players[0];
    p.field[1] = unit(3027);
    p.field[3] = unit(3052);
    p.field[2] = unit(3031);
    expect(delta(s, 0)).toBe(0);
    p.field[0]!.approvedData = { origin: "soul" };
    p.soul.push(card(3014));
    expect(delta(s, 0)).toBe(5);
    expect(delta(s, 3)).toBe(5);
    expect(delta(s, 2)).toBe(10);
    p.field[0] = unit(3028);
    expect(delta(s, 0)).toBe(0);
    expect(delta(s, 3)).toBe(0);
  });
  it("applies a single pair of hand guardians without trapping the player behind a forbidden cost", () => {
    const s = guardWindow(6010);
    s.attack!.approvedData = { pairGuard: true };
    s.players[1].hand = [card(11), card(21)];
    expect(legal(s).filter((m) => m.kind === "sentinel")).toHaveLength(0);
    const n = apply(s, { kind: "guard", id: s.players[1].hand[0].id });
    expect(legal(n).some((m) => m.kind === "pass")).toBe(false);
    expect(legal(n).some((m) => m.kind === "guard")).toBe(true);
    const done = apply(n, { kind: "guard", id: n.players[1].hand[0].id });
    expect(legal(done)).toContainEqual({ kind: "pass" });
    s.players[1].hand.pop();
    expect(legal(s).filter((m) => m.kind === "guard")).toHaveLength(0);
    expect(legal(s)).toContainEqual({ kind: "pass" });
  });
  it("honors both direction-specific guard locks, including blocked Intercepts", () => {
    const s = guardWindow(2017),
      p = s.players[1];
    p.hand = [card(42), card(47), card(21)];
    const allowed = () =>
      legal(s).flatMap((m) => (m.kind === "guard" ? [m.id] : []));
    expect(allowed()).not.toContain(p.hand[1].id);
    s.attack!.approvedData = { blockG2: true, noIntercept: true };
    expect(allowed()).not.toContain(p.hand[2].id);
    expect(legal(s).some((m) => m.kind === "intercept")).toBe(false);
  });
  it("resolves guard-triggered prompts on the right seat including the Sentinel observer", () => {
    const s = guardWindow(21, 0, true);
    s.players[0].field[3] = unit(2057);
    const p = s.players[1];
    p.hand.push(card(11));
    const paid = apply(s, {
      kind: "sentinel",
      id: p.hand.at(-1)!.id,
      discard: p.hand[0].id,
    });
    const n = pass(paid);
    expect(n.steps[0]).toMatchObject({ seat: 0, mode: "flip", key: 2057 });
    const done = pick(n);
    expect(done.players[0].hand).toHaveLength(4);
    expect(done.players[0].damage[0].up).toBe(false);
    expect(done.players[1].hand).toHaveLength(2);
    expect(done.battles?.at(-1)?.blocked).toBe(true);
  });
  it("runs Genjo's Vent before Counter Flip and respects decline", () => {
    const s = guardWindow();
    s.players[1].soul = [card(21)];
    s.players[1].damage[0].up = false;
    const n = pass(guard(s, 53));
    expect(apply(n, { kind: "skip" }).players[1].damage[0].up).toBe(false);
    const done = pick(pick(n));
    expect(done.players[1].damage[0].up).toBe(true);
    expect(done.players[1].soul).toHaveLength(0);
  });
  it("uses Chappie's updated Drop count and checks optional choices before leaving guard", () => {
    const s = guardWindow();
    s.players[1].drop = Array.from({ length: 9 }, () => card(21));
    const n = pass(guard(s, 2026));
    expect(n.steps[0]).toMatchObject({ mode: "library" });
    const skipped = apply(n, { kind: "skip" });
    expect(skipped.battles?.at(-1)?.shield).toBe(info(card(2026)).guard);
    expect(pick(n).battles?.at(-1)?.shield).toBe(info(card(2026)).guard + 5);
  });
  it("sends a defense card to Soul and never allows Candy Clown to reclaim that payment", () => {
    const s = guardWindow();
    s.players[1].soul = [card(47), card(21)];
    const n = pick(pass(guard(s, 3055)));
    expect(legal(n)).toEqual([{ kind: "pick", value: 1 }]);
    expect(pick(n, 1).players[1].soul.map((c) => c.key)).toEqual([47, 21]);
  });
  it("counts a Soul guard as fixed and allows a normal draft afterward", () => {
    const s = board(),
      p = s.players[1];
    p.hand = [card(21)];
    p.soul.push(card(6025));
    const n = apply(s, { kind: "strike", from: 0, to: 1, boost: false });
    expect(n.steps[0]).toMatchObject({ key: 6025, seat: 1, mode: "flip" });
    const done = pick(n);
    expect(done.attack?.fixedGuards).toBe(1);
    expect(done.attack?.guards[0].key).toBe(6025);
    expect(done.players[1].soul).toHaveLength(0);
    expect(done.players[1].damage[0].up).toBe(false);
  });
  it("allows no retroactive card gain from an optional Big League Bear payment", () => {
    const s = guardWindow();
    s.players[1].deck.push(card(3014));
    const n = pass(guard(s, 5080));
    expect(apply(n, { kind: "skip" }).players[1].soul).toHaveLength(0);
    const done = pick(n);
    expect(done.players[1].soul).toHaveLength(2);
    expect(done.players[1].field[1]?.bonus).toBe(3);
  });
});
describe("guardian edge cases", () => {
  it("re-evaluates Vanilla's continuous Shield after spending Soul", () => {
    const s = guardWindow();
    s.players[1].damage[0].up = false;
    s.players[1].soul = Array.from({ length: 6 }, () => card(21));
    const staged = guard(guard(s, 3074), 53);
    const base = info(card(3074)).guard + info(card(53)).guard;
    expect(staged.attack!.shield).toBe(base + 5);
    const paid = pick(pass(staged));
    expect(paid.attack!.shield).toBe(base);
    expect(shieldLines(paid).reduce((n, l) => n + l.amount, 0)).toBe(base);
  });
  it("supports distinct physical cards in a two-card Drop return and preserves the chosen order", () => {
    const s = guardWindow();
    const [a, b] = [card(47), card(47)];
    s.players[1].drop = [card(21), a, b];
    const n = pass(guard(s, 2054));
    expect(n.steps[0]).toMatchObject({ mode: "drop02" });
    expect(legal(n)).not.toContainEqual({ kind: "pick", value: 21 });
    const first = apply(n, { kind: "pick", value: 47, copy: b.id });
    expect(first.players[1].deck[0].id).toBe(b.id);
    expect(pick(first, 47).players[1].deck.slice(0, 2)).toEqual([a, b]);
  });
  it("recognizes Mandala aliases and forbids ordinary back-row interception", () => {
    const s = guardWindow();
    const p = s.players[1];
    p.field[1] = unit(5001);
    p.field[0] = unit(5032);
    p.field[3] = unit(5044);
    expect(legal(s)).not.toContainEqual({ kind: "intercept", slot: 3 });
    p.field[0].approvedData = { mandala: true };
    expect(legal(s)).toContainEqual({ kind: "intercept", slot: 3 });
    expect(guard(s, 5061).attack!.shield).toBe(info(card(5061)).guard + 5);
  });
  it("makes Hagakure's discard choice belong to the opponent and rechecks the cost", () => {
    const s = guardWindow();
    s.players[1].hand = [];
    const n = pick(pass(guard(s, 70)));
    expect(n.steps[0]).toMatchObject({ seat: 0, mode: "discard" });
    const done = pick(n, 2);
    expect(done.players[0].hand).toHaveLength(2);
    expect(done.players[1].hand).toHaveLength(0);
    expect(done.players[1].damage[0].up).toBe(false);
  });
  it("previews the unboosted Striken defense on the Persona circle only", () => {
    const s = board();
    s.players[1].field[1] = unit(6034);
    const m = { kind: "strike", from: 0, to: 1, boost: false } as const;
    const expected = info(card(6034)).power + 5;
    expect(previewBattle(s, m).defense).toBe(expected);
    expect(compareBattle(apply(s, m)).defense).toBe(expected);
  });
  it("keeps Miss Mist prevention distinct from the optional high-grade discard", () => {
    const low = guard(guardWindow(21, 1), 6007);
    expect(low.attack?.blocked).toBe(true);
    const high = guard(guardWindow(1, 1), 6007);
    expect(high.attack?.blocked).toBe(false);
    const paid = pick(pass(high));
    expect(paid.battles?.at(-1)?.shield).toBe(info(card(6007)).guard + 10);
  });
});
