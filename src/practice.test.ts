import { practice } from "./test-support/mechanics";
import { validateG, checkEntry } from "./legacy";
import { GuardDraft, StrideDraft } from "./match";
import { it, expect } from "vitest";
import {
  apply,
  legal,
  start,
  opening,
  offense,
  ready,
  power,
  type State,
  type Move,
} from "./game";
import { cards, validateFormat, packs } from "./cards";
import { choose, decision } from "./ai";
function go(s: State, kind: Move["kind"]) {
  const next = legal(s).find((m) => m.kind === kind);
  expect(next, kind).toBeDefined();
  return apply(s, next!);
}
it("lets the toss winner decide before hands are dealt", () => {
  const s = opening("Royal Paladin", 0);
  expect(s.players[0].hand.length).toBe(0);
  expect(apply(s, { kind: "first", seat: 1 }).active).toBe(1);
  expect(go(s, "first").players[1].hand.length).toBe(5);
});
it("keeps practice independent of the 80 base IDs and both starters", () => {
  for (let key = 1; key <= 80; key++) {
    const s = practice(key, 11);
    expect(cards[key].playable).toBe(true);
    expect(Number.isFinite(cards[key].power)).toBe(true);
    expect(s.players[0].hand.some((c) => c.key === key)).toBe(true);
    const call = legal(s).find(
      (m) => m.kind === "deploy" && m.id === s.players[0].hand[0].id,
    )!;
    expect(apply(s, call).players[0].field[0]?.key).toBe(key);
  }
  expect(start("Kagero", 1, 0).players[0].g).toEqual([]);
});
it("checks mixed-clan compatibility, G deck restrictions and card bans", () => {
  const pack = structuredClone(packs["Royal Paladin"]);
  pack.units.find(([k]) => k === 21)![0] = 26;
  expect(() => validateFormat("Royal Paladin", pack)).not.toThrow();
  pack.units.find(([k]) => k === 26)![0] = 22;
  expect(() => validateFormat("Royal Paladin", pack)).toThrow();
});
it("pays for Stride, tracks the heart and returns the G card face up", () => {
  const s = practice(0, 3);
  const p = s.players[0];
  p.ride = [];
  const n = go(go(s, "main"), "stride");
  expect(n.players[0].heart?.key).toBe(p.field[1]!.key);
  expect(power(n, 0, 1)).toBe(26);
  expect(go(go(n, "battle"), "strike").attack?.drive).toBe(3);
  const end = go(go(n, "battle"), "end");
  expect(end.players[0].g.some((g) => g.up)).toBe(true);
  expect(end.players[0].field[1]?.id).toBe(p.field[1]!.id);
});
it("requires four returns for Legion and only adds the mate on attack", () => {
  let s = go(go(practice(0, 5), "main"), "main");
  s = go(s, "legion");
  for (let i = 0; i < 4; i++) s = go(s, "pick");
  expect(s.players[0].mate?.key).toBe(21);
  expect(power(s, 0, 1)).toBe(11);
  const g = go(go(s, "battle"), "strike");
  expect(offense(g, 1, false)).toBe(21);
  const guarded = go(g, "gGuard");
  expect(guarded.attack?.shield).toBe(15);
  expect(guarded.players[1].drop.at(-1)?.key).toBe(53);
});
it("checks the order limit and keeps set orders on the table", () => {
  const s = go(go(practice(0, 5), "main"), "main");
  const n = go(s, "order");
  expect(n.players[0].orders).toHaveLength(1);
  expect(legal(n).some((m) => m.kind === "order")).toBe(false);
});
it("finishes sample practice matches", () => {
  for (const key of [0, 6, 8, 19, 27, 33, 79]) {
    let s = practice(key, 444 + key);
    for (let i = 0; i < 900 && s.phase !== "over"; i++)
      s = apply(s, choose(decision(s)));
    expect(s.phase).toBe("over");
  }
});

it("rejects two GB8 cards and prohibited abilities but accepts a gift icon", () => {
  const g = { name: "G", clan: "Kagero", gb: 8, gUnit: true };
  expect(() => validateG("Dragon Empire", [g, g])).toThrow(/GB8/);
  expect(() => validateG("Dragon Empire", Array(17).fill(g))).toThrow(/16/);
  for (const prop of ["over", "energy", "giftAbility"])
    expect(() =>
      checkEntry("Dragon Empire", { ...g, [prop]: true }, "G"),
    ).toThrow(/Excluded/);
  expect(() =>
    checkEntry("Dragon Empire", { ...g, giftIcon: true }, "G"),
  ).not.toThrow();
});
it("allows GB8 on first legal Stride only with an actual flip", () => {
  const s = go(go(practice(0, 7), "main"), "stride");
  const n = go(s, "generation");
  expect(power(n, 0, 1)).toBe(31);
  expect(n.players[0].g.filter((c) => c.up)).toHaveLength(1);
  expect(legal(n).some((m) => m.kind === "generation")).toBe(false);
  s.players[0].g = [];
  expect(legal(s).some((m) => m.kind === "generation")).toBe(false);
});
it("keeps Persona Ride separate from Crossride, Break Ride and LB costs", () => {
  const s = practice(0, 6);
  const v = go(s, "handRide");
  expect(v.players[0].hand.length).toBe(s.players[0].hand.length);
  expect(power(v, 0, 1)).toBe(11);
  const main = go(v, "main");
  expect(power(go(main, "limit"), 0, 1)).toBe(13);
  const cross = apply(s, { kind: "handRide", id: "lab-hand1" });
  expect(power(cross, 0, 1)).toBe(13);
  cross.players[0].soul = [];
  expect(power(cross, 0, 1)).toBe(11);
  cross.phase = "ride";
  expect(power(go(cross, "handRide"), 0, 1)).toBe(16);
});
it("refunds a G guardian in the draft and returns it face up after battle", () => {
  let n = go(go(go(go(practice(0, 9), "main"), "main"), "battle"), "strike");
  const draft = new GuardDraft(n);
  draft.add(legal(n).find((m) => m.kind === "gGuard")!);
  expect(draft.clear()).toEqual(n);
  n = go(go(n, "gGuard"), "pass");
  n.players[0].deck.push({ key: 42, id: "draw1" }, { key: 42, id: "draw2" });
  for (let i = 0; i < 2; i++) n = go(go(n, "reveal"), "collect");
  expect(n.players[1].g.some((c) => c.up)).toBe(true);
});
it("allows one Divine Skill and retires the complete overDress stack", () => {
  const s = go(go(practice(0, 5), "main"), "main");
  const n = go(s, "dress");
  expect(n.players[0].field[4]?.under).toHaveLength(1);
  const divine = go(n, "divine");
  expect(divine.players[0].bound).toHaveLength(1);
  expect(legal(divine).some((m) => m.kind === "divine")).toBe(false);
  const call = legal(divine).find((m) => m.kind === "deploy" && m.slot === 4)!;
  expect(apply(divine, call).players[0].drop.length).toBe(
    divine.players[0].drop.length + 2,
  );
});

it("lets the player revise the Stride hand payment without charging early", () => {
  const s = go(practice(0, 13), "main");
  const draft = new StrideDraft(legal(s));
  const hand = s.players[0].hand;
  draft.toggle(hand[2].id);
  expect(draft.confirmed).toBeUndefined();
  draft.toggle(hand[3].id);
  expect(draft.confirmed?.discard.length).toBe(2);
  draft.toggle(hand[2].id);
  draft.toggle(hand[3].id);
  draft.toggle(hand[0].id);
  expect(draft.confirmed?.discard).toEqual([hand[0].id]);
  expect(hand.length).toBe(6);
});
it("applies Front to the existing front only and resets after the turn", () => {
  const s = go(go(practice(0, 12), "main"), "main");
  s.players[0].field[2] = ready({ key: 21, id: "ally" });
  let n = go(go(go(go(s, "battle"), "strike"), "pass"), "reveal");
  n = go(n, "collect");
  expect(power(n, 0, 1)).toBe(16);
  expect(power(n, 0, 2)).toBe(15);
  expect(power(n, 0, 4)).toBe(8);
});
