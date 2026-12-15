import { fixtureDeck } from "./test-support/mechanics";
import { builtins, type Deck } from "./workshop";
import { it, expect } from "vitest";
import { newMatch, submit, resume, view, type Match } from "./session";
import { legal, actor, type Move } from "./game";
import { decision, choose } from "./ai";
const config = {
  id: "table",
  team: "Royal Paladin",
  seed: 42,
  lists: [fixtureDeck, builtins[1]] as [Deck, Deck],
} as const;
function send(m: Match, move: Move) {
  return submit(m, {
    match: m.setup.id,
    revision: m.events.length,
    seat: actor(m.state),
    move,
  });
}
it("rejects a duplicate, stale, foreign or wrong-player action before changing either board", () => {
  const m = newMatch(config);
  const cmd = {
    match: "table",
    seat: 0,
    revision: 0,
    move: { kind: "first", seat: 1 },
  } as const;
  const n = submit(m, cmd),
    snapshot = structuredClone(n);
  for (const bad of [
    cmd,
    { ...cmd, revision: 1 },
    { ...cmd, match: "other" },
    {
      ...cmd,
      seat: 1 as const,
      revision: 1,
      move: { kind: "redraw" as const, ids: [] },
    },
  ]) {
    expect(() => submit(n, bad)).toThrow();
    expect(n).toEqual(snapshot);
  }
  expect(() =>
    send(n, { kind: "redraw", ids: [n.state.players[1].hand[0].id] }),
  ).toThrow();
  expect(() => send(n, { kind: "redraw", ids: ["x", "x"] })).toThrow();
});
it("both seats choose their own redraw and the paid ride resumes identically without a second discard", () => {
  let m = send(newMatch(config), { kind: "first", seat: 0 });
  for (const seat of [0, 1] as const) {
    expect(actor(m.state)).toBe(seat);
    m = send(m, { kind: "redraw", ids: [m.state.players[seat].hand[1].id] });
  }
  m = send(m, legal(m.state).find((o) => o.kind === "ride")!);
  expect(m.state.steps[0].kind).toBe("priority");
  const restored = resume(
    JSON.parse(JSON.stringify({ setup: m.setup, events: m.events })),
  );
  expect(restored).toEqual(m);
  expect(restored.state.players[0].drop).toHaveLength(1);
  for (let i = 0; i < 900 && m.state.phase !== "over"; i++)
    m = send(m, choose(decision(m.state)));
  expect(m.state.phase).toBe("over");
  expect(resume(m).state).toEqual(m.state);
});
it("removes private identities, shuffled order, seed and pending options from the other seat", () => {
  const m = send(newMatch(config), { kind: "first", seat: 0 });
  for (const seat of [0, 1] as const) {
    const rival = m.state.players[1 - seat];
    const v = view(m, seat);
    const json = JSON.stringify(v);
    for (const c of [
      ...rival.hand,
      ...rival.ride,
      ...rival.g,
      ...rival.deck,
      ...m.state.players[seat].deck,
    ])
      expect(json).not.toContain('"' + c.id + '"');
    expect(v).not.toHaveProperty("seed");
    expect(v).not.toHaveProperty("events");
    if (seat) expect(v.moves).toEqual([]);
    v.players[seat].field[1]!.bonus = 999;
    expect(m.state.players[seat].field[1]?.bonus).toBe(0);
  }
});
