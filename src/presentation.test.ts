import { expect, it } from "vitest";
import "./test-support/mechanics";
import {
  scene,
  pass,
  play,
  duel,
  strike,
  guard,
} from "./test-support/battle-scene";
import { apply, legal, practice, ready, type State, type Move } from "./game";
import { preparePresentation } from "./presentation";
import { grant } from "./battle";
import { beats, verdict } from "./battle-scene";
import { powerChanges } from "./combat-ui";
import { GuardDraft } from "./match";
import { publicEvents } from "./events";
const view = (s: State, m: Move = pass) =>
  publicEvents(s, apply(s, m), m).find((e) => e.combat)?.combat;
const plan = (s: State, t: State, m: Move) =>
  preparePresentation(
    { querySelector: () => null } as unknown as HTMLElement,
    s,
    t,
    publicEvents(s, t, m),
    1,
    false,
    () => "",
  );

it("retains a visible 18K vs 23K block after the rules have cleared the guards", () => {
  const [before, after] = scene("block");
  expect(after.battles?.at(-1)).toMatchObject({
    attack: 18,
    defense: 23,
    outcome: "Blocked",
  });
  expect(after.attack).toBeUndefined();
  expect(after.players[0].drop.at(-1)?.key).toBe(47);
  expect(
    publicEvents(before, after, pass).find((e) => e.kind === "battle"),
  ).toMatchObject({
    combat: {
      attack: 18,
      defense: 23,
      outcome: "Blocked",
      from: 0,
      to: 1,
      guards: [{ key: 47, shield: 10, dest: "drop" }],
    },
  });
});
it("has one motion owner for each committed guard and each paid flip", () => {
  const s = play(duel(), strike(), guard, { kind: "guard", id: "private-1" });
  const block = plan(s, apply(s, pass), pass);
  expect([...block.played.owned]).toEqual(["private-0", "private-1"]);
  const board = practice(4, 8);
  const use = legal(board).find(
    (m) => m.kind === "skill" && m.effect === "ignite",
  )!;
  const next = apply(board, use);
  const skill = plan(board, next, use);
  expect(skill.steps.map((x) => x.kind)).toEqual(["source", "cost", "power"]);
  expect(skill.played.owned.size).toBe(3);
  expect(plan(next, next, use).steps).toHaveLength(0);
});
it("groups three recipients but preserves a separate second grant on the same physical unit", () => {
  const [s, t] = scene("buff");
  grant(t.players[0].field[2]!, 2, t.players[0].field[1]!, "Skill");
  expect(plan(s, t, pass).steps.map((x) => x.kind)).toEqual([
    "source",
    "power",
    "power",
  ]);
  expect(
    powerChanges(s, t)
      .filter((c) => c.slot === 2)
      .map((c) => [c.start, c.end]),
  ).toEqual([
    [8, 13],
    [13, 15],
  ]);
});

it("keeps the 1850ms block in order and preserves the verdict in reduced motion", () => {
  const c = view(scene("block")[0])!;
  expect(beats(c, 1, false).map((x) => [x.kind, x.ms])).toEqual([
    ["lock", 300],
    ["count", 250],
    ["strike", 200],
    ["contact", 100],
    ["result", 700],
    ["cleanup", 300],
  ]);
  expect(beats(c, 2, false).reduce((n, x) => n + x.ms, 0)).toBe(925);
  expect(beats(c, 1, true).map((x) => x.kind)).toEqual([
    "lock",
    "result",
    "cleanup",
  ]);
  expect(verdict(c)).toEqual(["Blocked", "5,000 short"]);
});
it("holds the guardians through a trigger tie, both damage checks and only then cleans up", () => {
  const s = duel(true);
  s.players[0].deck.push({ key: 42, id: "d1" }, { key: 42, id: "d2" });
  const draft = play(s, strike(1), guard);
  const lock = view(draft)!;
  expect(beats(lock, 1, false).map((x) => x.kind)).toEqual(["lock", "count"]);
  expect(lock.outcome).toBeUndefined();
  const check = play(draft, pass, { kind: "reveal" });
  const first = apply(check, { kind: "power", slot: 1 });
  expect(powerChanges(check, first)).toMatchObject([
    { seat: 1, slot: 1, start: 18, end: 23, duration: "This turn" },
  ]);
  const crit = { kind: "critical", slot: 1 } as const;
  const hit = view(first, crit)!;
  expect(hit).toMatchObject({
    attack: 23,
    defense: 23,
    guards: [{ dest: "hold" }],
  });
  expect(verdict(hit)).toEqual(["Hit", "Equal Power"]);
  const second = play(
    first,
    crit,
    { kind: "reveal" },
    { kind: "collect" },
    { kind: "reveal" },
  );
  expect(second.attack?.damage).toBe(1);
  expect(
    beats(view(second, { kind: "collect" })!, 1, false).map((x) => x.kind),
  ).toEqual(["cleanup"]);
});
it("distinguishes a broken shield, an unguarded miss, an Ally retirement and a perfect guard", () => {
  const s = duel();
  s.players[0].field[0] = ready({ id: "target", key: 42 });
  expect(view(play(s, strike(0, 0)))?.outcome).toBe("Ally retired");
  s.players[1].field[0]!.bonus = 0;
  expect(verdict(view(play(s, strike()))!)).toEqual(["Miss", "5,000 short"]);
  s.players[1].field[0]!.bonus = 20;
  const attack = play(s, strike());
  expect(verdict(view(apply(attack, guard))!)).toEqual(["Hit", "Guard broken"]);
  const pg = apply(attack, {
    kind: "sentinel",
    id: "private-2",
    discard: "private-4",
  });
  expect(verdict(view(pg)!)).toEqual(["Perfect guard", "Attack stopped"]);
});
it("tracks intercept origins, matching copies, Soul and G destinations and discarded drafts", () => {
  const s = duel();
  s.players[0].field[0] = ready({ id: "target", key: 2 });
  s.players[1].field[1] = ready({ id: "boss", key: 9 });
  s.players[0].g.push({ id: "guardG", key: 9103, up: false });
  const a = play(s, strike());
  const draft = new GuardDraft(a);
  draft.add(guard);
  expect(draft.clear()).toEqual(a);
  const intercept = { kind: "intercept", slot: 0 } as const;
  const m = legal(a).find((m) => m.kind === "gGuard")!;
  expect(m).toBeDefined();
  expect(publicEvents(a, apply(a, intercept), intercept)).toContainEqual(
    expect.objectContaining({ origin: 0 }),
  );
  const v = play(a, m, intercept, { kind: "guard", id: "private-3" });
  expect(view(v)?.guards.map((g) => g.dest)).toEqual(["g", "drop", "soul"]);
  const both = play(a, guard, { kind: "guard", id: "private-1" });
  expect(view(both)?.guards.map((g) => g.key)).toEqual([47, 47]);
});
it("lets a guard trigger resolve before impact and an on-hit decision follow it", () => {
  const s = duel();
  s.players[0].hand[0].key = 2026;
  const guardWindow = view(play(s, strike(), guard))!;
  expect(guardWindow.lock).toBe(true);
  expect(guardWindow.outcome).toBeUndefined();
  s.players[1].field[0]!.key = 35;
  s.players[1].damage.push({ id: "cost", key: 42, up: true });
  const hit = play(s, strike());
  expect(view(hit)?.outcome).toBe("Hit");
  expect(apply(hit, pass).steps.length).toBeGreaterThan(0);
});
it("does not fabricate cleanup on a finishing hit or animate a replacement", () => {
  const s = duel();
  s.players[0].damage = Array.from({ length: 5 }, (_, i) => ({
    key: 42,
    id: "old-" + i,
    up: true,
  }));
  s.players[0].deck.push({ key: 42, id: "last" });
  const check = play(s, strike(), pass, { kind: "reveal" });
  expect(apply(check, { kind: "collect" }).phase).toBe("over");
  expect(view(check, { kind: "collect" })?.outcome).toBeUndefined();
  const [a, b] = scene("buff");
  expect(powerChanges(a, b).map((d) => d.slot)).toEqual([0, 2, 4]);
  b.players[0].field[2]!.id = "replacement";
  expect(powerChanges(a, b).map((d) => d.slot)).toEqual([0, 4]);
});
