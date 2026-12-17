import { expect, it } from "vitest";
import { actor, legal, type Move } from "./game";
import { routePosition } from "./routes";
import { recommendations } from "./recommendations";
import {
  Sandbox,
  changeDeck,
  relocate,
  scenario,
  restore,
} from "./sandbox-model";
import { board, choices } from "./sandbox-view";

const strike: Move = { kind: "strike", from: 1, to: 1, boost: true };
const pick = (value: number): Move => ({ kind: "pick", value });
const twin: Move[] = [
  strike,
  { kind: "pass" },
  { kind: "reveal" },
  { kind: "collect" },
  { kind: "reveal" },
  { kind: "collect" },
];

it.each([0, 1, 2, 3, 4, 5])(
  "rebuilds both preset decks and branches after a retry for %i",
  (index) => {
    const game = new Sandbox(scenario(index));
    const markup = board(game.state);
    expect(markup.match(/class="unit /g)).toHaveLength(12);
    expect(markup).toContain("unitFrame");
    expect(markup).not.toMatch(/data-(action|ui)=/);
    expect(choices(game.state)).toContain("Attack");
    expect(game.state).toEqual(routePosition(index));
    expect(Sandbox.load(game.save()).state).toEqual(game.state);
    const first = legal(game.state)[0];
    game.play(first);
    const played = game.state;
    game.retry();
    expect(game.rows).toEqual([]);
    game.play(first);
    expect(game.state).toEqual(played);
    game.undo();
    expect(game.state).toEqual(routePosition(index));
  },
);

it("rewinds pending Flip, replaces the old future and replays a partial payment", () => {
  const game = new Sandbox(scenario(2));
  twin.forEach((m) => game.play(m));
  expect(choices(game.state)).toContain("Damage 1");
  const before = structuredClone(game.state),
    events = game.rows;
  game.play(pick(0));
  expect(game.rows.length).toBeGreaterThan(events.length);
  const other = Sandbox.load(game.save());
  expect(other.state).toEqual(game.state);
  expect(other.rows).toEqual(game.rows);
  other.undo();
  expect(other.state).toEqual(before);
  expect(other.rows).toEqual(events);
  other.play({ kind: "skip" });
  expect(other.state.players[0].damage.every((d) => d.up)).toBe(true);
  expect(Sandbox.load(other.save()).state).toEqual(other.state);
  expect(actor(other.state)).toBe(1);
  other.auto();
  expect(other.state.check).toBeDefined();
});

it("restores shuffled seed and event sequence on undo and repeat", () => {
  const game = new Sandbox(scenario(4));
  [
    { ...strike, boost: false },
    ...twin.slice(1),
    pick(0),
    pick(0),
  ].forEach((m) => game.play(m));
  const seed = game.state.seed;
  game.play({ kind: "skip" });
  expect(game.state.seed).not.toBe(seed);
  const after = game.state,
    rows = game.rows;
  game.undo();
  expect(game.state.seed).toBe(seed);
  game.play({ kind: "skip" });
  expect(game.state).toEqual(after);
  expect(game.rows).toEqual(rows);
});

it("moves a unique card between zones, changes both decks and preserves orientations", () => {
  const setup = scenario(2);
  changeDeck(setup, 0, recommendations[1]);
  changeDeck(setup, 1, recommendations[5]);
  setup.turn = 10;
  setup.active = 1;
  setup.phase = "ride";
  const p = setup.players[1];
  const card = p.hand[0];
  relocate(p, card, "field0");
  p.rest.push(card);
  relocate(p, p.hand[0], "damage");
  p.down.push(p.damage[0]);
  const top = p.ride[0];
  relocate(p, top, "deck");
  const next = Sandbox.load(new Sandbox(setup).save()).state;
  expect(next.players[0].field[1]?.key).toBe(16);
  expect(next.players[1].damage[0].up).toBe(false);
  expect(next.players[1].field[0]).toMatchObject({ id: card, rest: true });
  expect(next.players[1].deck.at(-1)?.id).toBe(top);
  expect(next).toMatchObject({ phase: "ride", turn: 10, active: 1 });
  relocate(p, card, "drop");
  expect(p.rest).toEqual([]);
  expect(restore(setup).players[1].drop.at(-1)?.id).toBe(card);
});

it("refuses invalid scenarios and illegal commands without replacing play", () => {
  const game = new Sandbox(scenario(2));
  const initial = game.save();
  const malformed = [
    "x".repeat(100001),
    "{",
    "{}",
    ...[
      { version: 2 },
      { phase: "guard" },
      { active: 4 },
      { turn: -1 },
      { moves: ["bad"] },
      { seed: 1.5 },
      { token: "forbidden" },
    ].map((change) => JSON.stringify({ ...JSON.parse(initial), ...change })),
  ];
  const broken = JSON.parse(initial);
  broken.players[0].hand[0] = broken.players[1].hand[0];
  malformed.push(JSON.stringify(broken));
  for (const raw of malformed) expect(() => Sandbox.load(raw)).toThrow();
  expect(() => game.play(pick(0))).toThrow();
  expect(game.save()).toBe(initial);
  const draft = scenario(1);
  draft.players[0].hand.push(draft.players[0].hand[0]);
  expect(() => restore(draft)).toThrow();
});

it.each([0, 1, 2, 3, 4, 5])(
  "replays a hit and a guard from preset %i, including any pending skill",
  (index) => {
    const game = new Sandbox(scenario(index));
    for (const guard of [false, true]) {
      game.retry();
      game.play({ ...strike, boost: [2, 3].includes(index) });
      if (index === 0) {
        game.play(pick(0));
        game.play(pick(2));
        game.play(pick(5));
      }
      if (guard) {
        for (let i = 0; i < 2; i++)
          game.play({ kind: "guard", id: game.state.players[1].hand[0].id });
      }
      for (const m of twin.slice(1)) {
        expect(choices(game.state)).toContain("data-sb");
        game.play(m);
        if (index === 3 && game.state.steps.length) game.play(pick(0));
      }
      expect(game.state.battles?.at(-1)?.outcome).toBe(
        guard ? "Blocked" : "Hit",
      );
      if (index===1 || (!guard && [2,4,5].includes(index))) {
        if (index === 5 || (index===1 && !guard)) {
          game.play({kind:"reveal"});
          game.play({kind:"collect"});
        }
        game.play(pick(0));
        if (index === 1 || index === 2) game.play(pick(1));
        game.play(pick(0));
        if (index === 2) game.play(pick(0));
        if (index === 4) {
          game.play(pick(game.state.players[0].deck.length - 1));
          game.play(pick(2));
          game.play({ kind: "skip" });
        }
        if (index === 5) for (const slot of [0, 2, 3]) game.play(pick(slot));
      }
      if(index===1)expect(game.state.players[0].field[1]?.rest).toBe(false);
      const replayed = Sandbox.load(game.save());
      expect(replayed.state).toEqual(game.state);
      expect(replayed.rows).toEqual(game.rows);
    }
  },
);

it("never re-exports unknown nested deck metadata", () => {
  const setup = scenario(0),
    seat = setup.players[0];
  seat.list = JSON.stringify({ ...JSON.parse(seat.list), token: "PRIVATE" });
  const loaded = Sandbox.load(JSON.stringify({ ...setup, moves: [] }));
  expect(loaded.save()).not.toContain("PRIVATE");
});
