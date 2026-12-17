import { CardPicker } from "./picker";
import { preparePayment, restorePayment } from "./payment";
import { it, expect } from "vitest";
import { apply, actor, legal, ready, start } from "./game";
import { event } from "./bt01";
import { windowEnd, windowStart } from "./timing";
import { passCount, suggestGuards } from "./guard-help";
import { GuardDraft } from "./match";
import {
  beginRun,
  finish,
  fresh,
  reconstruct,
  recover,
  record,
  loadData,
} from "./records";
import {
  branchAt,
  importReplay,
  exportReplay,
  statistics,
  canTakeOver,
} from "./review";
import { builtins } from "./workshop";
import { policy } from "./ai";
import { challenges } from "./challenges";
import { compareBattle } from "./battle";
const card = (key: number, id: string) => ({ key, id });
function attacking() {
  const s = start("Royal Paladin", 111, 1);
  s.phase = "battle";
  s.turn = 6;
  const [p, q] = s.players;
  p.field[1] = ready(card(1, "king"));
  p.hand = [card(47, "a"), card(47, "b"), card(42, "c"), card(11, "pg")];
  q.field[1] = ready(card(4, "dragon"));
  q.field[1].bonus = 12;
  return apply(s, { kind: "strike", from: 1, to: 1, boost: false });
}
it("suggests 15,20,25K vs 23K and an editable perfect guard without spending a card", () => {
  const s = attacking();
  expect(compareBattle(s)).toMatchObject({ attack: 23, defense: 11 });
  const plans = suggestGuards(s);
  expect(plans.map((p) => p.shield)).toEqual([15, 20, 25, 0]);
  expect(plans.map((p) => p.count)).toEqual([2, 2, 3, 2]);
  expect(plans.map((p) => p.label)).toEqual([
    "Minimum · One to pass",
    "Two to pass",
    "No pass from triggers",
    "Perfect Guard · choose discard",
  ]);
  expect(passCount(23, 23, 2)).toBe("Would hit");
  const draft = new GuardDraft(s);
  for (const p of plans)
    expect(draft.replace(p.moves).attack?.guards.length).toBeGreaterThan(0);
  expect(draft.remove(0)).toEqual(s);
  expect(s.players[0].hand).toHaveLength(4);
  const hidden = structuredClone(s);
  hidden.players[1].hand = [];
  hidden.players[1].deck.reverse();
  expect(suggestGuards(hidden)).toEqual(plans);
});
it("does not propose barred intercepts or duplicate shield totals", () => {
  const s = attacking();
  s.players[1].field[1]!.key = 2006;
  s.players[0].field[0] = ready(card(21, "ally"));
  s.players[0].hand = s.players[0].hand.slice(0, 2);
  expect(suggestGuards(s)).toHaveLength(1);
  expect(suggestGuards(s)[0].moves.every((m) => m.kind === "guard")).toBe(true);
});
it("offers the defender both copies with unique identities and queues the discard for the other player", () => {
  let s = attacking();
  const p = s.players[0];
  p.field[1]!.key = 4;
  p.damage = [{ ...card(42, "up"), up: true }];
  p.hand = [card(70, "one"), card(70, "two")];
  for (const id of ["one", "two"]) s = apply(s, { kind: "guard", id });
  s = apply(s, { kind: "pass" });
  expect(actor(s)).toBe(0);
  const priority = s.steps[0];
  if (priority.kind !== "priority") throw Error("Expected competing guardians");
  expect(
    priority.options.map((o) => o.kind === "effect" && o.identity?.card.id),
  ).toEqual(["one", "two"]);
  s = apply(s, { kind: "pick", value: 1 });
  s = apply(s, { kind: "pick", value: 0 });
  expect(actor(s)).toBe(1);
  s = apply(s, legal(s)[0]);
  expect(s.players[0].damage[0].up).toBe(false);
  expect(s.phase).toBe("drive");
});
it("keeps turn-player priority and isolates a nested cost from waiting triggers", () => {
  const s = attacking();
  s.steps.push(event(0, 7, "peek"));
  const waiting = windowStart(s);
  s.steps.push(
    event(0, 7, "peek"),
    event(1, 6, "flip", 5, true),
    event(1, 7, "peek"),
  );
  windowEnd(s, waiting, "On call");
  expect(actor(s)).toBe(1);
  expect(s.steps[0]).toMatchObject({
    kind: "priority",
    seat: 1,
    options: [{ optional: true }, { optional: false }],
  });
  expect(s.steps[2]).toEqual(waiting[0]);
});
it("restores a partly selected skill and replays a branch without changing history, stats or the suspended run", () => {
  const d = fresh(),
    r = beginRun(
      { ...builtins[0], notes: "private notes" },
      builtins[1],
      1,
      100,
    );
  d.active = beginRun(builtins[0], builtins[1], 0, 101);
  let s = reconstruct(r);
  expect(canTakeOver(s)).toBe(true);
  for (let i = 0; i < 600 && s.phase !== "over"; i++) {
    const m = policy(s, 1);
    record(r, s, m);
    s = apply(s, m);
  }
  expect(s.phase).toBe("over");
  finish(d, r, s);
  const original = structuredClone(d);
  const text = exportReplay(r);
  expect(text).not.toContain("private notes");
  const restored = importReplay(text);
  expect(restored.setup.roundTwo).toBe(true);
  expect(()=>importReplay(JSON.stringify({...JSON.parse(text), roundTwo:"true"}))).toThrow(/header/);
  expect(reconstruct(restored)).toEqual(s);
  const frame = r.events.findIndex(
    (e, i) => e.seat === 0 && i > 5 && e.move.kind === "guard",
  );
  const point = frame > 0 ? frame + 1 : 6;
  const copy = branchAt(r, point);
  expect(recover(copy).state).toEqual(reconstruct(r, point));
  finish(d, copy, s);
  expect(d).toEqual(original);
  expect(
    statistics([r, copy, restored, { ...r, campaign: 0 }], "Nation")[0][1]
      .total,
  ).toBe(1);
  const bad = JSON.parse(text);
  bad.events[0][0] = { kind: "end" };
  expect(() => importReplay(JSON.stringify(bad))).toThrow();
  expect(() => importReplay('{"schema":-1}')).toThrow(/Incompatible/);
  const saved = {
    ...d,
    active: {
      ...r,
      selection: {
        card: "",
        paid: [0],
        confirmMove: { kind: "pick", value: 1 },
      },
    },
  };
  expect(
    loadData({ getItem: () => JSON.stringify(saved) }).active?.selection,
  ).toEqual(saved.active.selection);
});
it("restores a partial Flip, validates both IDs before payment and keeps the nested search", () => {
  const initial = challenges[2].setup();
  const deploy = legal(initial).find(
    (m) =>
      m.kind === "deploy" &&
      m.slot === 4 &&
      m.id === initial.players[0].hand[0].id,
  )!;
  const s = apply(apply(initial, deploy), {kind:'pick',value:2});
  const [one, two] = s.players[0].damage.map((c) => c.id);
  const data = fresh(),
    r = beginRun(builtins[0], builtins[1], 1, 100);
  r.selection = { card: "", paymentIds: [two] };
  data.active = r;
  const stored = loadData({ getItem: () => JSON.stringify(data) }).active!
    .selection!.paymentIds;
  expect(restorePayment(s, stored)).toEqual([two]);
  expect(restorePayment(s, [one, one, "bad"])).toEqual([one]);
  expect(preparePayment(s, [one, one])).toBeUndefined();
  expect(preparePayment(s, [two])).toBeUndefined();
  const result = preparePayment(s, [two, one])!;
  expect(s.players[0].damage.every((c) => c.up)).toBe(true);
  expect(result.state.players[0].damage.every((c) => !c.up)).toBe(true);
  expect(result.events.reduce((a, e) => apply(a, e.move), s)).toEqual(
    result.state,
  );
  expect(result.state.steps[0]).toMatchObject({ kind: "effect", key: 5003 });
  const picker = new CardPicker(result.state);
  expect(picker.rows.map((r) => r.card.key)).toEqual([2, 4024]);
  expect(picker.rows.map((r) => r.moves.length)).toEqual([3, 4]);
  expect(picker.html()).not.toMatch(/class="artStatus">#\d+/);
  const target = result.state.players[0].deck.findIndex((c) => c.key === 4024);
  const nested = apply(apply(result.state, { kind: "pick", value: target }), {
    kind: "pick",
    value: 2,
  });
  expect(nested.players[0].field[2]?.key).toBe(4024);
});
it("pays Vent in selected physical order even as Soul indices shift", () => {
  const s = challenges[0].setup();
  s.steps = [event(0, 6, "vent", 2)];
  const [a, b, c] = s.players[0].soul;
  const paid = preparePayment(s, [a.id, c.id])!;
  expect(paid.state.players[0].soul).toEqual([b]);
  expect(paid.state.players[0].drop.slice(-2).map((d) => d.id)).toEqual([
    a.id,
    c.id,
  ]);
  expect(paid.state.steps[0]).toMatchObject({ kind: "effect", mode: "draw" });
});
it("reconstructs and imports a complete pre-window match", () => {
  const r = beginRun(builtins[0], builtins[1], 1, 90);
  delete r.setup.roundTwo;
  delete r.setup.timing;
  let s = reconstruct(r);
  for (let i = 0; i < 700 && s.phase !== "over"; i++) {
    const m = policy(s, 1);
    record(r, s, m);
    s = apply(s, m);
  }
  expect(s.phase).toBe("over");
  finish(fresh(), r, s);
  const payload=JSON.parse(exportReplay(r));
  expect(payload.roundTwo).toBe(false);
  delete payload.roundTwo;
  expect(reconstruct(importReplay(JSON.stringify(payload)))).toEqual(s);
});
it("restores old FIFO saves and keeps the simultaneous lesson deterministic", () => {
  const r = beginRun(builtins[0], builtins[1], 1, 100);
  delete r.setup.timing;
  expect(reconstruct(r).legacyQueue).toBe(true);
  const s = challenges[4].setup();
  const resolve = () =>
    // Cocoa now grants +3,000 when a card goes to the bottom. Pick its recipient first.
    [1, 1, 1, 4].reduce((a, value) => apply(a, { kind: "pick", value }), s);
  expect(resolve()).toEqual(resolve());
  expect(challenges[4].evaluate(resolve())).toBe("won");
});
