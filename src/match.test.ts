import "./test-support/mechanics";
import { it, expect } from "vitest";
import { cards } from "./cards";
import {
  start,
  ready,
  apply,
  legal,
  actor,
  power,
  type SkillMove,
} from "./game";
import {
  DiscardDraft,
  automaticCheck,
  GuardDraft,
  SkillDraft,
  fieldChoice,
  guardLabel,
  guardianCards,
  handGuardLabel,
} from "./match";
const c = (key: number) => ({ key, id: "test" + key });
const unit = (key: number) => ready(c(key));
function match() {
  const s = start("Royal Paladin", 7, 1);
  s.phase = "battle";
  s.turn = 7;
  const [p, q] = s.players;
  p.field = [unit(2), unit(1), unit(21), null, unit(3), null];
  p.field[0]!.rest = true;
  p.hand = [c(11), c(45), c(43), c(41)];
  p.damage = [9, 10, 12, 46].map((key) => ({ ...c(key), up: true }));
  q.field = [unit(22), unit(4), unit(23), unit(48), null, null];
  return s;
}
function attack() {
  return apply(match(), { kind: "strike", from: 1, to: 1, boost: false });
}
it("shows the actual shield for hand cards and interceptors, even with attack bonuses", () => {
  const s = attack();
  const moves = legal(s);
  const interceptor = s.players[0].field[0]!;
  interceptor.bonus = 10;
  expect(power(s, 0, 0)).toBe(19);
  expect(guardLabel(interceptor)).toBe("+5,000");
  expect(handGuardLabel(c(41), moves)).toBe("+5,000");
  expect(guardLabel(c(47))).toBe("+10,000");
  expect(guardLabel(c(1))).toBe("0");
  expect(guardLabel(c(9103))).toBe("+15,000");
  expect(handGuardLabel(c(11), moves)).toBe("Perfect");
  expect(handGuardLabel(c(11), [{ kind: "guard", id: c(11).id }])).toBe("0");
  expect(guardLabel(c(11), c(11).id)).toBe("Perfect");
  expect(handGuardLabel(c(9104), moves)).toBeUndefined();
  expect(handGuardLabel(c(9106), [{ kind: "blitz", id: c(9106).id }])).toBe(
    "+5,000",
  );
});
function main() {
  const s = match();
  s.active = 0;
  s.phase = "main";
  return s;
}
function skills(s: ReturnType<typeof match>, slot: number) {
  return legal(s).filter(
    (m): m is SkillMove => m.kind === "skill" && m.slot === slot,
  );
}
it("keeps displayed shield contributions in draft order across Blitz and refunds", () => {
  const s = attack();
  s.players[0].hand.push(c(9106), c(47));
  const draft = new GuardDraft(s);
  draft.add({ kind: "guard", id: c(47).id });
  draft.add({ kind: "blitz", id: c(9106).id });
  const paid = draft.add({ kind: "intercept", slot: 0 });
  expect(guardianCards(paid).map((card) => guardLabel(card))).toEqual([
    "+10,000",
    "+5,000",
    "+5,000",
  ]);
  expect(paid.attack?.shield).toBe(20);
  const removed = draft.remove(1);
  expect(guardianCards(removed).map((card) => card.key)).toEqual([47, 2]);
  expect(removed.attack?.shield).toBe(15);
});
it("can undo guards in any order, refund discards and restore the rested interceptor", () => {
  const s = attack(),
    draft = new GuardDraft(s);
  draft.add({ kind: "intercept", slot: 0 });
  draft.add({ kind: "guard", id: c(45).id });
  const paid = draft.add({ kind: "sentinel", id: c(11).id, discard: c(43).id });
  expect(paid.attack?.blocked).toBe(true);
  expect(paid.attack?.shield).toBe(10);
  const n = draft.remove(0);
  expect(n.players[0].field[0]).toEqual(s.players[0].field[0]);
  expect(n.attack?.shield).toBe(5);
  const refund = draft.remove(1);
  expect(refund.attack?.blocked).toBe(false);
  expect(refund.players[0].drop).toEqual(s.players[0].drop);
  expect(refund.players[0].hand).toEqual(
    s.players[0].hand.filter((v) => v.key !== 45),
  );
  expect(draft.clear()).toEqual(s);
  expect(() => new GuardDraft(apply(paid, { kind: "pass" }))).toThrow();
});
it("automates mandatory drive and damage reveals and collection, then pauses at the owner's choice", () => {
  const s = attack();
  s.players[1].deck.push(c(14), c(22));
  s.players[0].deck.push(c(46));
  s.players[1].field[1]!.bonus = 15;
  let n = apply(s, { kind: "pass" });
  for (let i = 0; i < 2; i++) {
    expect(actor(n)).toBe(1);
    n = apply(n, automaticCheck(n)!);
    expect(automaticCheck(n)?.kind).toBe("collect");
    n = apply(n, automaticCheck(n)!);
  }
  expect(n.phase).toBe("damage");
  expect(actor(n)).toBe(0);
  n = apply(n, automaticCheck(n)!);
  expect(automaticCheck(n)).toBeUndefined();
  expect(fieldChoice(legal(n), 1, 1)).toBeUndefined();
  n = apply(n, fieldChoice(legal(n), 0, 1)!);
  expect(fieldChoice(legal(n), 0, 1)?.kind).toBe("stand");
  expect(fieldChoice(legal(n), 0, 0)?.kind).toBe("stand");
  expect(apply(n, fieldChoice(legal(n), 0, 0)!).players[0].field[0]?.rest).toBe(
    false,
  );
});
it("revises a target and payment without mutating either board until confirm", () => {
  const s = main();
  s.steps.push({ kind: "retire", slot: 0 });
  const draft = new SkillDraft(skills(s, 0));
  expect(draft.accepts(1, 1)).toBe(false);
  expect(draft.accepts(1, 2)).toBe(true);
  draft.target = 0;
  draft.togglePayment(2);
  expect(draft.confirmed).toBeUndefined();
  draft.togglePayment(0);
  draft.togglePayment(0);
  draft.togglePayment(1);
  draft.target = 2;
  const n = apply(s, draft.confirmed!);
  expect(n.players[1].field[2]).toBeNull();
  expect(n.players[1].field[0]).toBeTruthy();
  expect(n.players[0].damage.map((d) => d.up)).toEqual([
    true,
    false,
    false,
    true,
  ]);
  expect(s.players[0].damage.every((d) => d.up)).toBe(true);
});
it("keeps Alfred’s continuous formation effect live after his activated call", () => {
  const s = main();
  expect(cards[1].skills.map((a) => a.timing)).toEqual(["CONT", "ACT"]);
  expect(cards[12].legacySkills.map((a) => a.timing)).toEqual(["ACT", "TRIG"]);
  expect(cards[12].skills.map((a) => a.timing)).toEqual(["TRIG", "ACT"]);
  s.players[0].deck.push(c(44));
  const draft = new SkillDraft(skills(s, 1));
  for (const i of [1, 3, 0]) draft.togglePayment(i);
  const paid = apply(s, draft.confirmed!);
  const picked = apply(paid, { kind: "pick", value: 44 });
  expect(legal(picked)).toContainEqual({ kind: "pick", value: 0 });
  const n = apply(picked, { kind: "pick", value: 3 });
  expect(power(n, 0, 1)).toBe(power(s, 0, 1) + 2);
  expect(skills(n, 1)).toHaveLength(0);
});
it("rests the scout before revealing partners, independent of draw order", () => {
  const s = main();
  const paid = apply(s, skills(s, 4)[0]);
  const options = legal(paid);
  paid.players[0].deck.reverse();
  expect(legal(paid)).toEqual(options);
  expect(options.filter((m) => m.kind !== "pick" || !m.copy)).toEqual([
    { kind: "pick", value: 12 },
    { kind: "pick", value: 46 },
    { kind: "skip" },
  ]);
  const n = apply(apply(paid, options[0]), { kind: "pick", value: 0 });
  expect(n.players[0].field[4]?.rest).toBe(true);
  expect(n.players[0].deck.length).toBe(s.players[0].deck.length - 1);
  expect(n.players[0].drop.at(-1)?.key).toBe(2);
  expect(skills(n, 4)).toHaveLength(0);
});
it("Conroe retires and pays one damage before searching", () => {
  const s = main();
  s.active = 1;
  const p = s.players[1];
  p.field[4] = unit(16);
  p.damage = [{ ...c(13), up: true }];
  p.deck.push(c(15));
  const paid = apply(s, skills(s, 4)[0]);
  expect(legal(paid)).not.toContainEqual({ kind: "pick", value: 22 });
  expect(paid.players[1].field[4]).toBeNull();
  expect(paid.players[1].drop.at(-1)?.key).toBe(16);
  expect(paid.players[1].damage[0].up).toBe(false);
  expect(
    apply(paid, { kind: "pick", value: 15 }).players[1].hand.at(-1)?.key,
  ).toBe(15);
});
it("lets you change a ride discard between identical copies before committing", () => {
  const s = start("Kagero", 14, 0);
  s.phase = "ride";
  const p = s.players[0];
  p.hand = [c(48), { key: 48, id: "copy" }];
  const draft = new DiscardDraft(
    s,
    legal(s).filter((m) => m.kind === "ride"),
  );
  draft.toggle("copy");
  draft.toggle("copy");
  expect(draft.confirmed).toBeUndefined();
  draft.toggle(c(48).id);
  draft.toggle("copy");
  expect(p.drop).toHaveLength(0);
  const n = apply(s, draft.confirmed!);
  expect(n.players[0].drop[0].id).toBe("copy");
  expect(n.players[0].hand).toEqual([c(48)]);
  expect(n.players[0].field[1]?.key).toBe(48);
});
it.each([43, 49])("uses the chosen hand card for cycle %i", (key) => {
  const s = main();
  s.players[0].field[3] = unit(key);
  const draft = new DiscardDraft(s, skills(s, 3));
  draft.toggle(c(41).id);
  const p = apply(s, draft.confirmed!).players[0];
  expect(p.drop[0]).toEqual(c(41));
  expect(p.hand).toHaveLength(4);
  expect(p.field[3]?.rest).toBe(true);
});
it("keeps the sentinel out of its own discard choices and refunds both cards on undo", () => {
  const s = attack(),
    guard = new GuardDraft(s);
  const draft = new DiscardDraft(
    s,
    legal(s).filter((m) => m.kind === "sentinel"),
  );
  draft.toggle(c(11).id);
  expect(draft.confirmed).toBeUndefined();
  draft.toggle(c(43).id);
  const n = guard.add(draft.confirmed!);
  expect(n.attack?.guards).toEqual([c(11)]);
  expect(n.players[0].drop).toEqual([c(43)]);
  expect(guard.remove(0)).toEqual(s);
});
