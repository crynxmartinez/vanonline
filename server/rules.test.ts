import { describe, expect, it } from "vitest";
import { actor, apply, other, practice, type Move } from "../src/game";
import { automaticCheck } from "../src/match";
import { policy } from "../src/ai";
import { builtins } from "../src/workshop";
import {
  begin,
  advance,
  tick,
  project,
  entry,
  deck,
  type Table,
} from "./rules";

function table() {
  const select = (i: number) =>
    entry.parse({ profile: { name: "Test " + i, art: 1 }, deck: builtins[i] });
  const t: Table = {
    entries: [select(0), select(1)],
    users: ["a", "b"],
    accepted: [true, true],
    deadline: 10000,
    revision: 0,
    at: 0,
    time: [900000, 900000],
  };
  begin(t, 1000);
  return t;
}
describe("Online Legacy Prem", () => {
  it("shows a hand activation without disclosing which hand card was used", () => {
    const board = practice(10, 8);
    const state = apply(board, {
      kind: "skill",
      effect: "exchange",
      slot: -1,
      target: 0,
      payment: [],
    });
    expect(project(state, 1).state.skillCues).toEqual([
      { kind: "ACT", slot: -1, key: null, seat: 1, seq: 1 },
    ]);
  });
  it("mirrors the source circle without sharing the private skill choice", () => {
    const state = apply(practice(7, 8), { kind: "deploy", id: "lab-sample", slot: 0 });
    const rival = project(state, 1).state;
    expect(rival.skillCues).toEqual([
      { kind: "AUTO", slot: 0, key: 7, seat: 1, seq: 1 },
    ]);
    expect(state.skillCues?.[0].seat).toBe(0);
    expect(rival.players[1].deck.at(-1)?.key).toBe(0);
  });
  it("uses the same deck validation as offline", () => {
    const bad = table().entries[0];
    bad.deck.units.pop();
    expect(() => deck(bad)).toThrow();
  });
  it("respects each player's viewpoint and never exposes a hidden hand, seed or draw order", () => {
    const t = table();
    t.state!.active = 1;
    const move: Move = { kind: "first", seat: 0 };
    expect(() => advance(t, 0, [move], 1100)).toThrow();
    advance(t, 1, [move], 1200);
    expect(t.state!.active).toBe(1);
    for (const seat of [0, 1] as const) {
      const { state, moves } = project(t.state!, seat);
      expect(state.active).toBe(other(seat));
      expect(state.seed).toBe(0);
      expect(state.players[0].hand).toEqual(t.state!.players[seat].hand);
      expect(state.players[1].hand.every((c) => c.key === 0)).toBe(true);
      expect(state.players.every((p) => p.deck.every((c) => c.key === 0))).toBe(
        true,
      );
      expect(moves.length).toBe(seat === 0 ? 1 : 0);
      expect(JSON.stringify(state)).not.toContain(
        t.state!.players[other(seat)].hand[0].id,
      );
    }
    expect(() =>
      advance(
        t,
        0,
        [{ kind: "redraw", ids: [t.state!.players[1].hand[0].id] }],
        1300,
      ),
    ).toThrow();
    expect(t.revision).toBe(1);
  });
  it("only charges the deciding player and reports timeout to both seats", () => {
    const t = table(),
      who = actor(t.state!);
    tick(t, 901000);
    expect(project(t.state!, who).state.winner).toBe(1);
    expect(project(t.state!, other(who)).state.winner).toBe(0);
    expect(t.revision).toBe(1);
  });
  it("completes a two-seat match including checks, attacks and turn transfers", () => {
    const t = table();
    let checks = 0;
    for (let turn = 0; turn < 1500 && t.state!.phase !== "over"; turn++) {
      const s = t.state!,
        who = actor(s);
      if (automaticCheck(s)) {
        tick(t, t.at + 1500);
        checks++;
        continue;
      }
      const { moves, state } = project(s, who);
      expect(moves.length).toBeGreaterThan(0);
      expect(actor(state)).toBe(0);
      const move =
        s.phase === "opening" || s.phase === "redraw"
          ? moves[0]
          : s.phase === "guard" && !s.steps.length
            ? moves.find((m) => m.kind === "pass")!
            : policy(s, 1);
      advance(t, who, [move], t.at + 100);
    }
    expect(checks).toBeGreaterThan(0);
    expect(t.state!.phase).toBe("over");
    expect(t.state!.turn).toBeGreaterThan(1);
  });
});
