import { expect, it } from "vitest";
import { practice, legal, apply } from "./game";
import { dropMove, sameDecision, highlights } from "./interaction";
import { publicEvents } from "./events";
it("distinguishes a harmless update from a changed decision", () => {
  const s = practice(4, 8),
    fresh = structuredClone(s);
  expect(sameDecision(s, fresh)).toBe(true);
  fresh.players[0].hand.pop();
  expect(sameDecision(s, fresh)).toBe(false);
});
it("restricts drag and drop to a legal choice for that physical copy", () => {
  const s = practice(7, 8),
    m = legal(s).find((m) => m.kind === "deploy")!;
  if (m.kind !== "deploy") throw Error("Missing call");
  expect(dropMove(s, m.id, "unit:0:" + m.slot)).toEqual(m);
  expect(dropMove(s, m.id, "unit:1:" + m.slot)).toBeUndefined();
  expect(dropMove(s, "other", "unit:0:" + m.slot)).toBeUndefined();
});
it("groups the visible payment and result, leaving engine state unchanged", () => {
  const s = practice(4, 8),
    move = legal(s).find((m) => m.kind === "skill" && m.effect === "ignite")!;
  const next = apply(s, move),
    snapshot = structuredClone(next);
  const events = publicEvents(s, next, move);
  expect(highlights(events).join(" ")).toMatch(/Flip 3.*\+5K/);
  expect(next).toEqual(snapshot);
  expect(highlights([])).toEqual([]);
});
