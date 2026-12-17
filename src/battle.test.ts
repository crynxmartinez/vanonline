import "./test-support/mechanics";
import { expect, it } from "vitest";
import {
  apply,
  legal,
  ready,
  start,
  power,
  defense,
  offense,
  type State,
  type Move,
} from "./game";
import {
  compareBattle,
  unitCritical,
  unitLines,
  grant,
  outlook,
  previewBattle,
  boostRestriction,
  type Strike,
} from "./battle";
import {
  roleFor,
  criticalBadge,
  battleFocus,
  roleTag,
  score,
  comparison,
  changeLabels,
  unitDetail,
  resultDetail,
} from "./combat-ui";
import { GuardDraft } from "./match";
import { project } from "../server/projection";
import { findCards, baseFilters, allCards, nation } from "./workshop";

const strike: Strike = { kind: "strike", from: 1, to: 1, boost: true };
function board() {
  const s = start("Royal Paladin", 91, 0);
  s.turn = 5;
  s.phase = "battle";
  const [p, q] = s.players;
  p.field[1] = ready({ key: 2, id: "blade" });
  p.field[4] = ready({ key: 44, id: "support" });
  p.deck.push({ key: 12, id: "drive1" });
  q.field[1] = ready({ key: 1, id: "king" });
  q.hand = [
    { key: 47, id: "ten" },
    { key: 42, id: "five" },
    { key: 11, id: "perfect" },
  ];
  return s;
}
const play = (s: State, ...moves: Move[]) =>
  moves.reduce((state, m) => apply(state, m), s);
const pass = { kind: "pass" } as const,
  reveal = { kind: "reveal" } as const;
const guard = { kind: "guard", id: "ten" } as const;
it("marks 2+ Critical on either side, including Rested Allies, and clears at turn end", () => {
  const s = board();
  expect(criticalBadge(unitCritical(s, 0, 1))).toBe("");
  expect(criticalBadge(unitCritical(s, 0, 0))).toBe("");
  s.players[0].field[4]!.critical = 2;
  s.players[0].field[4]!.rest = true;
  s.players[1].field[1]!.critical = 3;
  expect(criticalBadge(unitCritical(s, 0, 4))).toContain('data-critical="2"');
  expect(criticalBadge(unitCritical(s, 1, 1))).toContain('data-critical="3"');
  const next = apply(s, { kind: "end" });
  expect(unitCritical(next, 0, 4)).toBe(1);
  expect(unitCritical(next, 1, 1)).toBe(1);
});
it.each([2, 6001, 6006, 5002])("respects turn restrictions on passive Critical for %i", (key) => {
  const s = board(), p = s.players[1];
  p.approvedSet = p.roundTwo = true;
  p.field[1] = ready({ key, id: "boss" });
  if (key === 2) {
    for (const slot of [0, 2, 3, 4]) p.field[slot] = ready({ key: 42, id: "ally" + slot });
  }
  p.soul = (key === 5002 ? [2, 4024] : [32, 32, 32, 32]).map((key, i) => ({ key, id: "soul" + i }));
  expect(unitCritical(s, 1, 1)).toBe(key === 5002 ? 2 : 1);
  s.active = 1;
  expect(unitCritical(s, 1, 1)).toBe(2);
});
it("combines continuous and attack-only Critical on the attacker alone for both seats", () => {
  const s = apply(board(), strike);
  const p = s.players[0];
  p.approvedSet = true;
  p.field[1] = ready({ key: 5002, id: "majesty" });
  p.soul = [{ key: 2, id: "blade" }, { key: 4024, id: "dark" }];
  s.attack!.approvedData = { critical: 1 };
  expect(compareBattle(s).critical).toBe(3);
  for (const seat of [0, 1] as const) {
    const { state } = project(s, seat);
    expect(unitCritical(state, state.active, 1)).toBe(3);
    expect(unitCritical(state, state.active, 4)).toBe(1);
    expect(unitCritical(state, seat === 0 ? 1 : 0, 1)).toBe(1);
  }
  delete s.attack;
  expect(unitCritical(s, 0, 1)).toBe(2);
  p.soul.pop();
  expect(unitCritical(s, 0, 1)).toBe(1);
});
function verify(s: State) {
  const c = compareBattle(s);
  expect(c.attack).toBe(offense(s, s.attack!.from, s.attack!.boost));
  expect(c.defense).toBe(defense(s));
  return c;
}
it("shows the exact boost pair, holds the final tally through damage, then removes just the support", () => {
  const s = board();
  expect(previewBattle(s, { ...strike, boost: false }).attack).toBe(9);
  const preview = previewBattle(s, strike);
  expect(preview.attackLines.map((l) => l.amount)).toEqual([9, 6, 4]);
  expect(preview).toEqual(verify(apply(s, strike)));
  let drive = play(s, strike, guard, pass, reveal);
  expect(verify(drive)).toMatchObject({ attack: 19, defense: 21, shield: 10 });
  expect(outlook(drive, verify(drive))).toContain("1 × +5K");
  const after = apply(drive, { kind: "power", slot: 1 });
  expect(changeLabels(drive, after)[0].label).toContain("Llew · +5K");
  const hit = play(after, { kind: "critical", slot: 4 });
  expect(hit.battles?.[0]).toMatchObject({
    attack: 24,
    defense: 21,
    outcome: "Hit",
    critical: 1,
  });
  hit.players[1].deck.push({ key: 12, id: "defense" });
  const changed = play(hit, reveal, { kind: "power", slot: 1 });
  expect(comparison(changed)?.defense).toBe(21);
  expect(defense(changed)).toBe(26);
  const end = apply(changed, { kind: "critical", slot: 1 });
  expect(power(end, 0, 1)).toBe(14);
  expect(power(end, 1, 1)).toBe(16);
  expect(comparison(end)?.attack).toBe(24);
  expect(resultDetail(end.battles![0])).toContain("Wingal");
  expect(unitLines(apply(end, { kind: "end" }), 0, 1)).toHaveLength(1);
});
it("updates for shields, intercept and perfect guard without committing the draft", () => {
  const s = board();
  s.players[1].field[0] = ready({ key: 2, id: "guarding" });
  const first = apply(s, strike),
    draft = new GuardDraft(first);
  draft.add(guard);
  let v = draft.add({ kind: "intercept", slot: 0 });
  expect(verify(v).defenseLines.at(-1)?.source).toContain("Intercept");
  expect(outlook(v, verify(v))).toContain("No pass");
  v = draft.remove(1);
  expect(verify(v).defense).toBe(21);
  v = draft.add({ kind: "sentinel", id: "perfect", discard: "five" });
  expect(outlook(v, verify(v))).toBe("Perfect guard");
  expect(score(v, verify(v), battleFocus(v, [], "", []), true)).toContain(
    "Edit",
  );
  expect(draft.remove(1).players[1].hand).toHaveLength(2);
  expect(draft.clear()).toEqual(first);
  expect(
    play(
      v,
      pass,
      reveal,
      { kind: "power", slot: 1 },
      { kind: "critical", slot: 1 },
    ).battles![0].outcome,
  ).toBe("Perfect guard");
});
it.each([
  [0, 19, "Blocked"],
  [4, 24, "Hit"],
] as const)("tracks a trigger assigned to slot %i", (slot, attack, outcome) => {
  const s = board();
  s.players[0].field[0] = ready({ key: 44, id: "another" });
  const d = play(s, strike, guard, pass, reveal, { kind: "power", slot });
  expect(verify(d).attack).toBe(attack);
  if (slot === 0) expect(outlook(d, verify(d))).toBe("Blocked");
  expect(play(d, { kind: "critical", slot: 0 }).battles![0]).toMatchObject({
    attack,
    outcome,
  });
});
it("handles ties, back-row targets, repeated copies and AI direction", () => {
  const s = board();
  s.active = 1;
  s.players[1].field[0] = ready({ key: 23, id: "a" });
  s.players[1].field[2] = ready({ key: 23, id: "b" });
  s.players[0].field[3] = ready({ key: 23, id: "c" });
  const m: Strike = { kind: "strike", from: 0, to: 3, boost: false };
  const g = apply(s, m),
    f = battleFocus(g, legal(g), "", []);
  expect(roleFor(f, true, 2)).toBe("");
  expect(roleFor(f, true, 0)).toBe("attacking");
  expect(roleFor(f, false, 3)).toBe("targeted");
  expect(roleFor(f, true, 3)).toBe("");

  expect(outlook(g, verify(g))).toContain("Tie");
  expect(apply(g, pass).battles![0].outcome).toBe("Ally retired");
});
it("distinguishes live conditions, independent triggers and older aggregate bonuses", () => {
  const s = board(),
    p = s.players[0];
  const u = (p.field[1] = ready({ key: 1, id: "alfred" }));
  p.field[0] = ready({ key: 2, id: "one" });
  p.field[2] = ready({ key: 2, id: "two" });
  expect(power(s, 0, 1)).toBe(17);
  expect(unitDetail(s, u)).toContain("3 Allies");
  expect(boostRestriction(s, 1)).toBe("");
  p.field[2] = null;
  expect(power(s, 0, 1)).toBe(15);
  u.bonus = 2;
  for (const id of ["a", "b"]) grant(u, 5, { key: 12, id }, "drive trigger");
  expect(unitLines(s, 0, 1).map((l) => l.amount)).toEqual([11, 5, 5, 2, 4]);
  expect(
    unitLines(s, 0, 1)
      .slice(1, 3)
      .map((l) => l.sourceId),
  ).toEqual(["a", "b"]);
});
it("keeps both checks and distinct sources on a twin drive", () => {
  const s = board();
  s.players[0].field[1] = ready({ key: 9, id: "twin" });
  s.players[0].deck.push({ key: 12, id: "drive2" });
  let v = play(s, strike, pass);
  expect(v.attack?.drive).toBe(2);
  for (let i = 0; i < 2; i++)
    v = play(
      v,
      reveal,
      { kind: "power", slot: 1 },
      { kind: "critical", slot: 1 },
    );
  expect(v.attack?.damage).toBe(3);
  expect(
    v.battles![0].attackLines.filter((l) => l.sourceId).map((l) => l.sourceId),
  ).toEqual(["drive2", "drive1"]);
});
it("keeps the last attack separate when a blazing Ally stands and attacks again", () => {
  const s = board();
  s.players[0].field[0] = {
    ...ready({ key: 4, id: "blaze" }),
    blaze: true,
    bonus: 5,
  };
  s.players[1].field[0] = ready({ key: 42, id: "victim" });
  const v = play(s, { kind: "strike", from: 0, to: 0, boost: false }, pass);
  expect(v.battles?.[0].stood).toBe(true);
  expect(v.players[0].field[0]?.rest).toBe(false);
  const next = apply(v, { kind: "strike", from: 0, to: 1, boost: false });
  expect(comparison(next)?.target).toContain("Alfred");
});
it("filters by parent nation across clans and combines with the other filters", () => {
  const keter = findCards({ ...baseFilters, nation: "Keter Sanctuary" });
  expect(keter).toEqual(expect.arrayContaining([1, 6]));
  expect(keter).not.toContain(4);
  expect(
    findCards({ ...baseFilters, nation: "Keter Sanctuary", clan: "Kagero" }),
  ).toEqual([]);
  expect(
    findCards({
      ...baseFilters,
      nation: "Dragon Empire",
      grade: "3",
      search: "overlord",
    }),
  ).toEqual([4, 5005]);
  const byNation = [...new Set(allCards.map((c) => nation(c.clan)))].flatMap(
    (nation) => findCards({ ...baseFilters, nation }),
  );
  expect(byNation.sort((a, b) => a - b)).toEqual(findCards(baseFilters));
});
it("offers a preview without changing the selected attacker or moving the booster", () => {
  const s = board();
  const before = structuredClone(s);
  const options = legal(s).filter((m) => m.kind === "strike" && m.to === 1);
  const chosen = battleFocus(s, legal(s), "unit:0:1", []);
  expect(roleFor(chosen, true, 1)).toBe("attacking");
  expect(chosen?.to).toBeUndefined();
  const f = battleFocus(s, legal(s), "unit:0:1", options);
  expect(roleTag(roleFor(f, true, 4), f?.possible)).toContain("Boost?");
  const active = battleFocus(apply(s, strike), [], "", []);
  expect(roleTag(roleFor(active, true, 4), active?.possible)).toContain(">Boost<");
  expect(roleFor(active, true, 1)).toBe("attacking");
  expect(roleFor(active, false, 1)).toBe("targeted");
  expect(score(s, comparison(s, f), f, false)).toContain("ATK 19K");
  const solo = battleFocus(s, legal(s), "unit:0:1", options, {
    ...strike,
    boost: false,
  });
  expect(comparison(s, solo)?.attack).toBe(9);
  expect(roleFor(solo, true, 4)).toBe("");
  expect(s).toEqual(before);
});
it("lists a Blitz separately from a G Guardian and removes only the refunded source", () => {
  const s = board(),
    q = s.players[1];
  s.players[0].field[1] = ready({ key: 9, id: "g3" });
  q.g.push({ key: 9103, id: "g", up: false });
  q.hand.push({ key: 9106, id: "blitz" });
  const draft = new GuardDraft(apply(s, strike));
  const blitz = draft.add({ kind: "blitz", id: "blitz" });
  const m = legal(blitz).find((m) => m.kind === "gGuard")!;
  const both = verify(draft.add(m));
  expect(both.defenseLines.map((l) => l.amount)).toEqual([11, 5, 15]);
  expect(both.defenseLines[1].source).toContain("Blitz");
  expect(both.defenseLines[2].source).toContain("G Guardian");
  expect(verify(draft.remove(0)).defense).toBe(26);
});
it("groups Front gains by recipient, including on a settled check", () => {
  const s = board();
  s.players[0].field[0] = ready({ key: 44, id: "wing" });
  s.players[0].deck.push({ key: 9105, id: "front" });
  const before = play(s, strike, pass, reveal);
  const after = apply(before, { kind: "collect" });
  expect(changeLabels(before, after).map((c) => c.slot)).toEqual([0, 1]);
  expect(after.battles?.[0].attack).toBe(24);
});
