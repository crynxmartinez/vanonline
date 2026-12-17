import { expect, it } from "vitest";
import { apply, legal, ready, onlineMoves } from "./game";
import { duel, scene, play, strike, guard } from "./test-support/battle-scene";
import { comparison, score } from "./combat-ui";
import { automaticCheck } from "./match";
import * as payments from "./payment";
import { project, advance, type Table } from "../server/rules";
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
  },
);
