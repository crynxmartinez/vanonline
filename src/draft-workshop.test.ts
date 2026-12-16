import { expect, it } from "vitest";
import { builtins, editCard, problem } from "./workshop";
import { cards } from "./cards";
import { propose, review, totals, improvesIssue } from "./deck-tools";
import { importList, exportList } from "./lab-lists";
import { recommendations } from "./recommendations";
import { draftPractice, restore } from "./sandbox-model";
import { draftComparison } from "./recommendations-ui";

it("repairs a full Main lacking a trigger without raising a second issue", () => {
  const d = structuredClone(builtins[0]);
  const trigger = d.units.find(([k]) => cards[k].trigger)![0];
  const replacement = d.units.find(
    ([k]) => !cards[k].trigger && totals(d).names.get(cards[k].name)! < 4,
  )![0];
  editCard(d, "Main", trigger, -1);
  editCard(d, "Main", replacement, 1);
  const [issue] = review(d);
  expect(issue.id).toBe("trigger");
  const next = propose(d, "Main", trigger, replacement).next!;
  expect(improvesIssue(d, issue)).toBe(false);
  expect(improvesIssue(next, issue)).toBe(true);
  expect(problem(next)).toBe("");
});

it("practices each combo from its legal draft with editor changes isolated", () => {
  for (const r of recommendations) {
    const d = { ...structuredClone(r), name: "Draft" };
    const setup = draftPractice(d);
    expect(setup.phase).toBe("battle");
    expect(restore(setup).players[0].field[1]?.key).toBe(d.ride[3]);
    expect(importList(setup.players[0].list, "read").name).toBe("Draft");
    expect(exportList(d)).toBe(exportList({ ...r, name: "Draft" }));
  }
});

it("keeps a custom Ride line and its Main in practice and in comparison", () => {
  const d = structuredClone(builtins[1]);
  const original = structuredClone(d);
  d.name = "Different";
  const [out] = d.units.find(([k]) => !cards[k].trigger)!;
  const incoming = Object.values(cards).find(
    (c) =>
      c.playable &&
      !c.trigger &&
      !c.gUnit &&
      !!propose(d, "Main", c.key, out).next,
  )!;
  const next = propose(d, "Main", incoming.key, out).next!;
  const setup = draftPractice(next);
  expect(setup.phase).toBe("main");
  const p = restore(setup).players[0];
  expect(p.history.map((c) => c.key)).toEqual(next.ride);
  expect(importList(setup.players[0].list, "read").units).toEqual(next.units);
  const comparison = draftComparison(next, [original]);
  expect(comparison.decks[comparison.selected]).toEqual(next);
  expect(comparison.decks[comparison.compare]).toEqual(original);
  expect(comparison.settings.boss).toBe(0);
  expect(comparison.settings.pieces[0].keys).toEqual([d.ride[3]]);
  expect(() => draftPractice({ ...d, units: [] })).toThrow();
});

it("opens a custom Main if the owner removed a required lesson card", () => {
  const d = structuredClone(recommendations[2]);
  const wolf = 4076;
  for (let i = 0; i < 4 && d.units.some(([key]) => key === wolf); i++) {
    const candidate = Object.values(cards).find(
      (c) => !c.trigger && !!propose(d, "Main", c.key, wolf).next,
    )!;
    editCard(d, "Main", wolf, -1);
    editCard(d, "Main", candidate.key, 1);
  }
  expect(problem(d)).toBe("");
  const practice = draftPractice(d);
  expect(practice.phase).toBe("main");
  expect(importList(practice.players[0].list, "read").units).toEqual(d.units);
  expect(draftComparison(d, []).settings.boss).toBe(4008);
});

it("repairs repeated wrong-nation copies one at a time", () => {
  const d = structuredClone(builtins[0]);
  const [key] = d.units.find(([k, n]) => !cards[k].trigger && n >= 2)!;
  editCard(d, "Main", key, -2);
  d.units.push([4, 2]);
  const issue = review(d).find((i) => i.focus === 4)!;
  const next = propose(d, "Main", key, 4).next!;
  expect(improvesIssue(next, issue)).toBe(true);
  expect(problem(next)).toBeTruthy();
  expect(problem(propose(next, "Main", key, 4).next!)).toBe("");
});
