import { expect, it } from "vitest";
import { apply, legal, ready, onlineMoves } from "../src/game";
import {
  duel,
  scene,
  play,
  strike,
  guard,
} from "../src/test-support/battle-scene";
import { comparison, score } from "../src/combat-ui";
import { automaticCheck, AutomaticRun } from "../src/match";
import * as payments from "../src/payment";
import { project, advance, type Table } from "./rules";
import "../src/test-support/mechanics";
import { preparePresentation } from "../src/presentation";
import { cards } from "../src/cards";
function position() {
  const s = duel();
  s.phase = "main";
  s.active = 0;
  const p = s.players[0];
  p.approvedSet = p.roundTwo = p.personaSet = p.supportSet = p.chainSet = true;
  p.field[1] = ready({ key: 4001, id: "boss" });
  p.hand = [
    { id: "copy", key: 4001 },
    { id: "otherCopy", key: 4001 },
  ];
  p.damage = [0, 1].map((i) => ({ id: "damage" + i, key: 2, up: true }));
  for (const slot of [0, 2, 3])
    p.field[slot] = ready({ key: 42, id: "ally" + slot });
  return s;
}
const forecast = (s: ReturnType<typeof duel>) =>
  score(s, comparison(s, undefined), undefined, false);
it("updates the editable gap and counts only still assignable checks", () => {
  const [s] = scene("tie");
  expect(forecast(s)).toContain("One to pass");
  expect(forecast(apply(s, { kind: "power", slot: 0 }))).toContain(
    "5,000 short",
  );
  expect(forecast(apply(s, { kind: "power", slot: 1 }))).toContain(
    "Equal Power · Would hit",
  );
  expect(forecast(apply(s,{kind:"power",slot:0}))).toContain("0 drive");
  const draft = play(duel(), strike(), guard);
  expect(forecast(draft)).toContain("5,000 short");
  draft.attack!.drive = 2;
  draft.players[0].field[1]!.bonus += 5;
  expect(forecast(draft)).toContain("Two to pass");
  draft.attack!.drive = 1;
  expect(forecast(draft)).toContain("No pass from triggers");
  draft.attack!.blocked = true;
  expect(forecast(draft)).toContain("Perfect guard");
});
it("never auto-advances a mixed decision", () => {
  const [s] = scene("tie");
  onlineMoves.set(s, [{ kind: "collect" }, { kind: "power", slot: 1 }]);
  expect(automaticCheck(s)).toBeUndefined();
});
it.each(["flip", "copy"] as const)(
  "edits and commits the whole %s cost exactly once",
  (branch) => {
    const s = position(),
      snapshot = structuredClone(s);
    const act = legal(s).find((m) => m.kind === "skill" && m.slot === 1)!;
    const draft = new payments.PhantomDraft(s, act);
    draft.choose(branch);
    const index = branch === "flip" ? 0 : 1;
    draft.toggle(branch, index);
    draft.toggle(branch, index);
    expect(draft.resources).toEqual([]);
    expect(draft.prepare(s)).toBeUndefined();
    draft.toggle(branch, index);
    if (branch === "flip") draft.toggle(branch, 1);
    draft.toggle("ally", 1);
    draft.toggle("ally", 2);
    draft.toggle("ally", 2);
    expect(draft.allies).toEqual([]);
    for (const i of [3, 0, 2]) draft.toggle("ally", i);
    const batch = draft.prepare(s)!;
    expect(s).toEqual(snapshot);
    expect(batch.state.skillCues).toHaveLength(1);
    const p = batch.state.players[0];
    expect(p.drop.map((c) => c.id)).toEqual([
      ...(branch === "copy" ? ["otherCopy"] : []),
      "ally3",
      "ally0",
      "ally2",
    ]);
    expect(p.damage.filter((d) => d.up)).toHaveLength(
      branch === "copy" ? 2 : 0,
    );
    expect(p.field[1]?.critical).toBe(2);
    expect(batch.state.steps[0]).toMatchObject({ seat: 1, mode: "retire" });
    const moves = batch.events.map((e) => e.move);
    const owner = project(s, 0);
    onlineMoves.set(owner.state, owner.moves);
    const local = new payments.PhantomDraft(owner.state, act);
    local.choose(branch);
    local.toggle(branch, index);
    if (branch === "flip") local.toggle(branch, 1);
    for (const i of [3, 0, 2]) local.toggle("ally", i);
    expect(local.prepare(owner.state)!.events.map((e) => e.move)).toEqual(
      moves,
    );
    const t = { state: s, at: 0, time: [90000, 90000], revision: 1 } as Table;
    expect(() => advance(t, 0, moves.slice(0, -1), 100)).toThrow();
    expect(t.state).toEqual(snapshot);
    advance(t, 0, moves, 110);
    expect(t.revision).toBe(2);
    expect(() => advance(t, 0, moves, 111)).toThrow();
    expect(t.state!.players[0].drop).toEqual(p.drop);
    expect(
      project(t.state!, 1).state.players[1].hand.every((x) =>
        x.id.startsWith("hidden-"),
      ),
    ).toBe(true);
    expect(t.events!.filter((e) => e.kind === "skill")).toHaveLength(1);
    for (const seat of [0, 1] as const) {
      const view = project(s, seat).state,
        after = project(t.state!, seat).state;
      const rows = t.events!.map((e) => ({
        ...e,
        seat: (e.seat === seat ? 0 : 1) as 0 | 1,
      }));
      for (const mode of [
        "Standard",
        "Cinematic",
        "Quick",
        "Reduced Motion",
        "Learning",
      ] as const) {
        const plan = preparePresentation(
          { querySelector: () => null } as unknown as HTMLElement,
          view,
          after,
          rows,
          1,
          mode === "Reduced Motion",
          () => "",
          mode,
        );
        const kinds = plan.steps
          .map((x) => x.kind)
          .filter((x) => ["source", "cost", "sacrifice", "power"].includes(x));
        expect(kinds).toEqual(["source", "cost", "sacrifice", "power"]);
        expect(
          [...plan.played.owned].filter((id) => id.startsWith("ally")),
        ).toHaveLength(3);
        expect(plan.played.skills.size).toBe(1);
      }
    }
  },
);

it("leaves Draw ordering with the player, advancing only once Power is assigned", () => {
  const base = duel(true);
  base.players[1].deck.push({
    id: "draw",
    key: Object.values(cards).find((c) => c.trigger === "Draw")!.key,
  });
  const s = play(base, strike(1), guard, { kind: "pass" }, { kind: "reveal" });
  expect(automaticCheck(s)).toBeUndefined();
  const next = apply(s, { kind: "power", slot: 1 });
  const automatic = automaticCheck(next)!;
  expect(automatic).toEqual({ kind: "drawTrigger" });
  expect(apply(next, automatic)).toEqual(apply(next, { kind: "drawTrigger" }));
});

it("bounds repeated forced states and resets at a new decision", () => {
  const run = new AutomaticRun();
  const s = play(duel(), strike(), { kind: "pass" });
  const m = automaticCheck(s)!;
  expect(run.accept(s, m)).toBe(true);
  expect(run.accept(structuredClone(s), m)).toBe(false);
  run.reset();
  for (let i = 0; i < 64; i++)
    expect(run.accept({ ...s, turn: i }, m)).toBe(true);
  expect(run.accept({ ...s, turn: 69 }, m)).toBe(false);
});

it.each(["flip", "copy"] as const)(
  "stops the %s batch if Grim Reaper draws the last card",
  (branch) => {
    const s = position(),
      p = s.players[0];
    p.deck = p.deck.slice(0, 1);
    p.field[0] = ready({ id: "grim", key: 4050 });
    const act = legal(s).find((m) => m.kind === "skill" && m.slot === 1)!;
    const draft = new payments.PhantomDraft(s, act);
    draft.choose(branch);
    draft.toggle(branch, 0);
    if (branch === "flip") draft.toggle(branch, 1);
    for (const i of [0, 2, 3]) draft.toggle("ally", i);
    const batch = draft.prepare(s)!;
    expect(batch.state.phase).toBe("over");
    expect(batch.state.players[0].field[2]?.id).toBe("ally2");
    const t = { state: s, at: 0, time: [90000, 90000], revision: 1 } as Table;
    advance(
      t,
      0,
      [
        ...batch.events.map((e) => e.move),
        { kind: "pick", value: 2 },
        { kind: "pick", value: 3 },
      ],
      110,
    );
    expect(t.state!.phase).toBe("over");
    expect(t.state!.players[0].drop).toEqual(batch.state.players[0].drop);
    expect(t.revision).toBe(2);
  },
);

it("shows the two retiring copies' AUTO effects after payment and before the boss bonus", () => {
  const s = position(),
    p = s.players[0];
  p.field[0]!.key = 4049;
  p.field[2]!.key = 4049;
  p.field[3]!.key = 4050;
  const act = legal(s).find((m) => m.kind === "skill" && m.slot === 1)!;
  const draft = new payments.PhantomDraft(s, act);
  draft.choose("copy");
  draft.toggle("copy", 0);
  for (const i of [2, 0, 3]) draft.toggle("ally", i);
  const batch = draft.prepare(s)!;
  const t = { state: s, at: 0, time: [90000, 90000], revision: 1 } as Table;
  advance(
    t,
    0,
    batch.events.map((e) => e.move),
    110,
  );
  expect(t.state!.skillCues!.map((c) => [c.slot, c.kind])).toEqual([
    [1, "ACT"],
    [2, "AUTO"],
    [0, "AUTO"],
    [3, "AUTO"],
  ]);
  const plan = preparePresentation(
    { querySelector: () => null } as unknown as HTMLElement,
    s,
    t.state!,
    t.events!,
    1,
    false,
    () => "",
    "Cinematic",
  );
  expect(
    plan.steps
      .map((x) => x.kind)
      .filter((k) => ["source", "cost", "power", "sacrifice"].includes(k)),
  ).toEqual([
    "source",
    "cost",
    "sacrifice",
    "source",
    "source",
    "source",
    "power",
    "power",
    "power",
  ]);
});
