import { describe, expect, it } from "vitest";
import { actor, apply, other, practice, type Move } from "../src/game";
import { automaticCheck } from "../src/match";
import { policy } from "../src/ai";
import { builtins } from "../src/workshop";
import { routePosition } from "../src/routes";
import { duel, strike, guard, pass } from "../src/test-support/battle-scene";
import {
  begin,
  advance,
  tick,
  history,
  finish,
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
  it("delivers a complete guard batch in one revision with only public comparison fields",()=>{
    const t=table();
    t.state=apply(duel(),strike());
    const revision=t.revision;
    advance(t,0,[guard,pass],1100);
    expect(t.revision).toBe(revision+1);
    const battle=t.events!.find(e=>e.combat)!.combat!;
    Object.assign(battle,{field:"never-send"});
    Object.assign(battle.guards[0],{privateId:"never-send"});
    const rows=history(t).events;
    expect(rows.find(e=>e.combat)).toMatchObject({seat:1,combat:{from:0,to:1,attack:18,defense:23,outcome:"Blocked",guards:[{key:47,dest:"drop"}]}});
    expect(JSON.stringify(rows)).not.toMatch(/private-|never-send|attackLines|sourceId/);
    for(const seat of [0,1] as const){
      const {state}=project(t.state,seat);
      expect(state.attack).toBeUndefined();
      expect(state.battles).toEqual([]);
      expect(state.players[1-seat].hand.some(c=>c.key===11)).toBe(false);
    }
  });
  it("bounds public history, strips nested metadata and omits unknown event types", () => {
    const t = table();
    t.events = Array.from({ length: 240 }, (_, i) => ({
      seat: 0 as const,
      seq: i + 1,
      turn: 1,
      phase: "main",
      kind: "move",
      text: "Hand +1",
      internal: { secret: "never-send" },
    }));
    finish(t, 1, "Surrender");
    expect(history(t, 0)).toMatchObject({
      oldest: 2,
      cursor: 241,
      reset: true,
    });
    expect(t.events).toHaveLength(240);
    expect(JSON.stringify(history(t))).not.toContain("never-send");
    t.events[238].kind = "unknown";
    t.events[238].text = "never-send";
    expect(history(t, 238)).toMatchObject({
      oldest: 241,
      cursor: 241,
      events: [{ seq: 241 }],
      reset: true,
    });
  });
  it.each([0, 1] as const)(
    "seat %i can search a duplicate, draw and shuffle without disclosing other copies",
    (seat) => {
      const t = table(),
        s = t.state!;
      s.phase = "main";
      s.active = seat;
      const p = s.players[seat];
      s.steps = [{ kind: "find", search: "exchange" }];
      p.deck = [
        { id: "secret-A", key: 2 },
        { id: "secret-tail", key: 3 },
        { id: "secret-B", key: 2 },
      ];
      const mine = project(s, seat);
      for (const view of [mine, project(s, other(seat))])
        expect(JSON.stringify(view).includes("secret-")).toBe(false);
      expect(mine.moves[1]).toMatchObject({ kind: "pick", value: 2 });
      advance(t, seat, [mine.moves[1]], 2000);
      expect(t.state!.players[seat].hand).toContainEqual({
        key: 2,
        id: "secret-B",
      });
      expect(
        JSON.stringify(project(t.state!, other(seat))).includes("secret-"),
      ).toBe(false);
      expect(JSON.stringify(history(t)).includes("secret-")).toBe(false);
      expect(
        JSON.stringify(project(t.state!, seat)).includes("secret-tail"),
      ).toBe(false);
    },
  );
  it("withholds unknown nested event fields in both serialized projections", () => {
    const board = practice(7, 8);
    const state = apply(board, { kind: "deploy", id: "lab-sample", slot: 0 });
    const secret = {
      privateEvents: [{ detail: { card: "private-sentinel" } }],
    };
    for (const item of [
      state,
      state.players[0],
      state.players[0].field[0]!,
      state.skillCues![0],
      state.steps[0],
    ])
      Object.assign(item, secret);
    for (const seat of [0, 1] as const)
      expect(
        JSON.stringify(project(state, seat)).includes("private-sentinel"),
      ).toBe(false);
  });
  it.each([0, 1] as const)(
    "keeps seat %i's private library usable without leaking deck order",
    (seat) => {
      const t = table();
      const s = t.state!;
      s.phase = "main";
      s.active = seat;
      const p = s.players[seat];
      p.deck = [
        { key: 3, id: "hidden-tail" },
        { key: 42, id: "hidden-second" },
        { key: 2, id: "hidden-first" },
      ];
      p.damage.push({ key: 3, id: "hidden-damage", up: false });
      p.hand.push({ key: 2, id: "hidden-hand" });
      s.steps = [
        {
          kind: "effect",
          mode: "library",
          key: 1,
          remaining: 1,
          optional: false,
          seat,
          sequence: {
            ops: ["order"],
            slot: 1,
            card: p.field[1]!,
            ids: ["hidden-second", "hidden-first"],
            used: [],
          },
        },
      ];
      const rival = project(s, other(seat));
      expect(JSON.stringify(rival).includes("hidden-tail")).toBe(false);
      for (const privateId of [
        "hidden-first",
        "hidden-second",
        "hidden-damage",
        "hidden-hand",
      ])
        expect(JSON.stringify(rival).includes('"' + privateId + '"')).toBe(
          false,
        );
      expect(rival.moves).toEqual([]);
      const mine = project(s, seat);
      expect(mine.state.players[0].deck.map((c) => c.key)).toEqual([2, 42, 0]);
      expect(mine.moves).toEqual([
        { kind: "pick", value: 0 },
        { kind: "pick", value: 1 },
      ]);
      expect(JSON.stringify(mine).includes("hidden-first")).toBe(false);
      advance(t, seat, [mine.moves[0]], 2000);
      expect(t.state!.players[seat].deck[0].id).toBe("hidden-first");
    },
  );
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
    const state = apply(practice(7, 8), {
      kind: "deploy",
      id: "lab-sample",
      slot: 0,
    });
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
  it("charges decision time after unattended checks while both tabs are suspended", () => {
    const t = table();
    t.state = routePosition(2);
    advance(t, 0, [{ kind: "strike", from: 1, to: 1, boost: true }], 1000);
    advance(t, 1, [{ kind: "pass" }], 1000);
    tick(t, 1000 + 3500 + 899999);
    expect(t.state!.steps[0]).toMatchObject({ mode: "flip", key: 4008 });
    expect(t.at).toBe(4500);
    expect(t.revision).toBe(6);
    tick(t, 1000 + 3500 + 900000);
    expect(t.state).toMatchObject({
      phase: "over",
      winner: 1,
      reason: "Time expired",
    });
    expect(t.time).toEqual([0, 900000]);
    expect(t.revision).toBe(7);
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
