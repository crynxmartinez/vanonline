import { expect, test } from "vitest";
import { start, ready } from "./game";
import { recommendations } from "./recommendations";
import { builtins } from "./workshop";
import {
  preset,
  trial,
  measure,
  found,
  nextDecision,
  readiness,
  type Settings,
} from "./analyzer";

const stern = recommendations[2];
const setup = () => start(stern.team, 201, 0, [stern, builtins[0]]);
const opening: Settings = {
  ...preset(2),
  boss: 0,
  deadline: 0,
  mulligan: "none",
  pieces: [{ zone: "hand", keys: [4076], count: 1 }],
};

test("matches overlapping alternatives once per physical copy and separates Ride", () => {
  const p = setup().players[0];
  const pair = [
    { zone: "hand", keys: [2, 4024], count: 1 },
    { zone: "hand", keys: [2], count: 1 },
  ] as const;
  p.hand = [{ id: "blade", key: 2 }];
  expect(found(p, pair)).toBe(false);
  p.hand.push({ id: "dark", key: 4024 });
  expect(found(p, pair)).toBe(true);
  expect(found(p, [{ zone: "ride", keys: [4008], count: 1 }])).toBe(true);
  expect(found(p, [{ zone: "hand", keys: [4008], count: 1 }])).toBe(false);
  expect(found(p, [{ zone: "hand", keys: [2], count: 2 }])).toBe(false);
});

test("fixed sampling agrees with 1 − C(46,5)/C(50,5) to within 5 percentage points", async () => {
  const exact =
    1 - [0, 1, 2, 3, 4].reduce((p, k) => (p * (46 - k)) / (50 - k), 1);
  const [result] = await measure([stern], opening, 71, 1000);
  expect(Math.abs(result.pieces / 1000 - exact)).toBeLessThan(0.05);
  expect(result.start).toBe(0);
  expect(result.evaluated).toBe(1000);
  expect(result.success).toBeDefined();
  expect(result.failure).toBeDefined();
}, 30000);

test("extremes, matched settings and deterministic seeds", async () => {
  const settings: Settings = {
    ...opening,
    pieces: [{ zone: "ride", keys: [4008], count: 1 }],
  };
  const results = await measure([stern, recommendations[0]], settings, 92, 100);
  expect(results[0].pieces).toBe(100);
  expect(results[1].pieces).toBe(0);
  expect(await measure([stern, recommendations[0]], settings, 92, 100)).toEqual(
    results,
  );
});

test("cancel before another batch can publish", async () => {
  const controller = new AbortController();
  const progress: number[] = [];
  await expect(
    measure([stern], opening, 71, 1000, controller.signal, (n) => {
      progress.push(n);
      controller.abort();
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(progress.length).toBe(1);
  expect(progress[0]).toBeLessThan(1000);
});

test("hidden tails, opponent hand and random state cannot steer our choices", () => {
  const s = setup();
  for (const phase of ["redraw", "ride", "main"] as const) {
    s.phase = phase;
    const changed = structuredClone(s);
    changed.players[0].deck.reverse();
    changed.players[1].deck.reverse();
    changed.players[1].hand = [];
    changed.seed++;
    expect(nextDecision(changed, preset(2))).toEqual(
      nextDecision(s, preset(2)),
    );
  }
});

test("a boosted Stern needs two face-up damage and two discards, then still needs a hit", () => {
  const s = setup(),
    p = s.players[0];
  s.phase = "battle";
  p.field[1] = ready({ id: "boss", key: 4008 });
  p.field[4] = ready({ id: "wolf", key: 4076 });
  p.soul = [{ key: 4019, id: "blau" }];
  p.damage = p.deck.splice(0, 2).map((c) => ({ ...c, up: true }));
  const before = structuredClone(s);
  expect(readiness(s, preset(2))).toEqual("hit");
  expect(s).toEqual(before);
  p.damage[0].up = false;
  expect(readiness(s, preset(2))).toContain("Flip");
  p.damage[0].up = true;
  p.hand.length = 1;
  expect(readiness(s, preset(2))).toContain("discard");
});

test("a reserved hand copy cannot double as The End's discard", () => {
  const s = setup(),
    p = s.players[0];
  s.phase = "battle";
  p.field[1] = ready({ id: "boss", key: 5005 });
  p.damage = p.deck.splice(0, 2).map((c) => ({ ...c, up: true }));
  p.hand = [{ key: 5005, id: "kept" }];
  const settings = preset(1);
  expect(readiness(s, settings)).toBe("hit");
  settings.pieces.push({ zone: "hand", keys: [5005], count: 1 });
  expect(readiness(s, settings)).toContain("spare");
  p.hand.push({ key: 5005, id: "spare" });
  expect(readiness(s, settings)).toBe("hit");
});

test.each(recommendations.map((d, i) => [d.name, i] as const))(
  "legal, repeatable openings and payable paths for %s",
  (_name, i) => {
    const d = recommendations[i],
      settings = preset(i);
    const outcomes = Array.from({ length: 24 }, (_, seed) =>
      trial(d, settings, seed + 401),
    );
    expect(outcomes.filter((t) => t.unknown)).toEqual([]);
    expect(outcomes.some((t) => t.start)).toBe(true);
    expect(outcomes[0]).toEqual(trial(d, settings, 401));
    expect(trial(d, { ...settings, first: 1 }, 411).unknown).toBeFalsy();
  },
  30000,
);

test("occupied circles and protected copies remain out of legal calls", () => {
  const s = setup(),
    p = s.players[0],
    settings = preset(2);
  s.phase = "main";
  s.turn = 5;
  p.field[1] = ready({ key: 4008, id: "boss" });
  p.hand = [{ key: 4076, id: "wolf" }];
  expect(nextDecision(s, settings)).toMatchObject({ kind: "deploy", slot: 4 });
  p.field[4] = ready({ key: 4077, id: "other" });
  expect(nextDecision(s, settings)).toEqual({ kind: "battle" });
  p.field[4] = null;
  settings.pieces.push({ zone: "hand", count: 1, keys: [4076] });
  expect(nextDecision(s, settings)).toEqual({ kind: "battle" });
  s.phase = "battle";
  p.field = [0, 1, 2, 3, 4, 5].map((i) =>
    ready({ key: i === 1 ? 2009 : 75, id: String(i) }),
  );
  expect(readiness(s, preset(3))).toContain("open");
});

test("unsupported input contributes no estimate", async () => {
  const [report] = await measure([{ ...stern, units: [] }], opening, 1, 100);
  expect(report).toMatchObject({
    evaluated: 0,
    skipped: 100,
    start: 0,
    pieces: 0,
  });
});

test("the analyzer probes Stern and Riviere's alternative payments without consuming a reserved card", () => {
  const s = setup(),
    p = s.players[0];
  p.approvedSet = p.personaSet = p.supportSet = p.chainSet = p.roundTwo = true;
  s.phase = "battle";
  p.field[1] = ready({ id: "boss", key: 4008 });
  p.field[4] = ready({ id: "wolf", key: 4076 });
  p.hand = [{ key: 4008, id: "spare" }];
  p.damage = p.deck.splice(0, 2).map((c) => ({ ...c, up: true }));
  p.damage[1].up = false;
  expect(readiness(s, preset(2))).toBe("hit");
  const reserve = preset(2);
  reserve.pieces.push({ keys: [4008], zone: "hand", count: 1 });
  expect(readiness(s, reserve)).toContain("Flip");
  p.hand = [];
  p.field[1] = ready({ id: "top", key: 7002 });
  p.field[0] = ready({ id: "left", key: 7005 });
  p.field[2] = ready({ id: "right", key: 7006 });
  expect(readiness(s, preset(5))).toContain("spare");
  p.damage[1].up = true;
  expect(readiness(s, preset(5))).toBe("hit");
});

test("Riviere can call its spare as the third Ally when it can afford Flip 2", () => {
  const s = setup(),
    p = s.players[0];
  s.turn = 7;
  s.phase = "main";
  p.chainSet = p.supportSet = p.personaSet = p.approvedSet = p.roundTwo = true;
  p.field[1] = ready({ id: "riviere", key: 7002 });
  p.field[2] = ready({ id: "right", key: 7006 });
  p.field[0] = ready({ id: "left", key: 7005 });
  p.damage = p.deck.splice(0, 2).map((c) => ({ ...c, up: true }));
  p.hand = [{ id: "spare", key: 7002 }];
  expect(nextDecision(s, preset(5))).toMatchObject({
    kind: "deploy",
    id: "spare",
  });
  p.damage[1].up = false;
  expect(nextDecision(s, preset(5))?.kind).toBe("battle");
});
