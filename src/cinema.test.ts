import { it, expect } from "vitest";
import "./test-support/mechanics";
import {
  scene,
  pass,
  duel,
  play,
  guard,
  strike,
} from "./test-support/battle-scene";
import { apply, practice, legal, ready, type State, type Move } from "./game";
import { beats, verdict } from "./battle-scene";
import { publicEvents } from "./events";
import { preparePresentation } from "./presentation";
import {
  chooseMode,
  presentations,
  checkTiming,
  rideTime,
  signature,
  type Presentation,
} from "./cinema";
import { project } from "../server/projection";
import { cardMotions } from "./motion";
import { grant } from "./battle";
import { fresh, loadData } from "./records";

const block = () => {
  const [s, t] = scene("block");
  return publicEvents(s, t, pass).find((x) => x.combat)!.combat!;
};
it("retains the committed 18,000 vs 23,000 through all nine beats before cleanup", () => {
  const c = block(),
    sequence = beats(c, 1, false, "Cinematic");
  expect(sequence.map((x) => x.ms)).toEqual([
    500, 400, 400, 350, 300, 180, 400, 1000, 450,
  ]);
  expect(sequence.reduce((n, x) => n + x.ms, 0)).toBe(3980);
  expect(verdict(c)).toEqual(["Blocked", "5,000 short"]);
});

const plan = (
  a: State,
  b: State,
  move: Move = pass,
  mode: Presentation = "Cinematic",
  events = publicEvents(a, b, move),
) =>
  preparePresentation(
    { querySelector: () => null } as unknown as HTMLElement,
    a,
    b,
    events,
    1,
    false,
    () => "",
    mode,
  );
const kinds = (a: State, b: State, m: Move = pass) =>
  plan(a, b, m).steps.map((x) => x.kind);
it("honors existing preferences, independent speed and system motion", () => {
  const data = fresh(),
    raw = JSON.stringify({
      ...data,
      prefs: { reduced: true, speed: 0.5, mute: true },
    });
  const prefs = loadData({ getItem: () => raw }).prefs;
  expect(prefs).toMatchObject({
    reduced: true,
    presentation: "Cinematic",
    speed: 0.5,
    mute: true,
  });
  expect(chooseMode(prefs)).toBe("Reduced Motion");
  expect(chooseMode(data.prefs, true)).toBe("Reduced Motion");
  expect(chooseMode(data.prefs)).toBe("Cinematic");
  expect(rideTime(3, "ride")).toBeGreaterThanOrEqual(2500);
});
it("holds the potential sixth damage face down, then uses the ordinary flip", () => {
  for (const rate of [0.5, 1, 1.5, 2]) {
    for (const mode of ["Cinematic", "Learning"] as const) {
      const ordinary = checkTiming(mode, false, rate);
      expect(ordinary).toEqual({ delay: 0, duration: 850 / rate });
      expect(checkTiming(mode, true, rate)).toEqual({
        delay: 1000 / rate, duration: ordinary.duration,
      });
    }
  }
  expect(checkTiming("Quick", true, 1)).toEqual({ delay: 0, duration: 330 });
  expect(checkTiming("Standard", true, 1)).toEqual({ delay: 0, duration: 540 });
  expect(checkTiming("Reduced Motion", true, 1)).toEqual({ delay: 0, duration: 0 });
});
it.each(presentations)(
  "plans %s without changing a single rules field",
  (mode) => {
    const [a, b] = scene("block"),
      saved = structuredClone([a, b]);
    for (const rate of [0.5, 1, 1.5, 2]) {
      const stages = beats(block(), rate, false, mode);
      expect(
        stages.find((x) => x.kind === "result")!.ms,
      ).toBeGreaterThanOrEqual(350);
      expect(stages.at(-1)?.kind).toBe("cleanup");
      if (mode === "Reduced Motion")
        expect(stages.map((x) => x.kind)).toEqual([
          "lock",
          "result",
          "cleanup",
        ]);
    }
    plan(a, b, pass, mode);
    expect([a, b]).toEqual(saved);
    expect(b).toEqual(apply(a, pass));
  },
);
it("holds a stationary block for at least one second before Drop with reduced motion", () => {
  const steps = beats(block(), 2, true, "Cinematic");
  expect(steps.map(s => s.kind)).toEqual(["lock", "result", "cleanup"]);
  expect(steps[1].ms).toBeGreaterThanOrEqual(1000);
});

it("keeps a confirmed batch of identical guardians until after the block", () => {
  const a = play(duel(), strike());
  const second = { kind: "guard", id: "private-1" } as const;
  const first = apply(a, guard), both = apply(first, second), end = apply(both, pass);
  const events = [
    ...publicEvents(a, first, guard),
    ...publicEvents(first, both, second),
    ...publicEvents(both, end, pass),
  ];
  const p = plan(a, end, pass, "Cinematic", events);
  expect(p.steps.map(s => s.kind)).toEqual([
    "lock","shield","count","prepare","strike","contact","reaction","result","cleanup",
  ]);
  expect([...p.played.owned]).toEqual(["private-0","private-1"]);
  expect(events.find(e=>e.combat)?.combat).toMatchObject({
    attack: 18, defense: 33, outcome: "Blocked",
    guards: [{ key:47, dest:"drop" },{ key:47, dest:"drop" }],
  });
});

it("limits the boss cue to evidence of retirement and stand", () => {
  expect([
    signature(4001, false, false),
    signature(8, true, false),
    signature(null, true, true),
  ]).toEqual(["", "", ""]);
  expect([signature(4001, true, false), signature(8, false, true)]).toEqual([
    "vortex",
    "surge",
  ]);
});
it("times the actual Flip 3 at 3s, with one entrance and no replay on a duplicate snapshot", () => {
  const a = practice(4, 8),
    m = legal(a).find((x) => x.kind === "skill" && x.effect === "ignite")!,
    b = apply(a, m),
    p = plan(a, b, m);
  expect(p.steps.map((x) => x.kind)).toEqual([
    "focus",
    "lift",
    "glow",
    "source",
    "cost",
    "energy",
    "power",
  ]);
  expect(p.steps.reduce((n, x) => n + x.ms, 0)).toBe(3000);
  expect(p.played.owned.size).toBe(3);
  expect(kinds(b, b, m)).toEqual([]);
  for (const seat of [0, 1] as const) {
    const old = project(a, seat).state,
      newer = project(b, seat).state;
    expect(
      cardMotions(old, newer).filter((x) => x.kind === "flip"),
    ).toHaveLength(3);
  }
});
it("retains equal hit, broken shield and perfect prevention without cancelling drive", () => {
  const [a, b] = scene("tie");
  const c = publicEvents(a, b, pass).find((x) => x.combat)!.combat!;
  expect(verdict(c, "Cinematic")).toEqual(["Hit", "Equal Power"]);
  expect(kinds(a, b)).toEqual([
    "power",
    "status",
    "prepare",
    "strike",
    "contact",
    "reaction",
    "result",
  ]);
  const s = duel();
  s.players[1].field[0]!.bonus = 20;
  const guarded = play(s, strike(), guard);
  expect(
    verdict(
      publicEvents(guarded, apply(guarded, pass), pass).find((x) => x.combat)!
        .combat!,
      "Cinematic",
    ),
  ).toEqual(["Guard broken", "5,000 over"]);
  const pg = play(duel(true), strike(1), {
    kind: "sentinel",
    id: "private-2",
    discard: "private-4",
  });
  const lock = apply(pg, pass);
  expect(kinds(pg, lock)).not.toContain("result");
  const check = play(lock, { kind: "reveal" }, { kind: "power", slot: 1 });
  const m = { kind: "critical", slot: 0 } as const;
  const verdictFrame = publicEvents(check, apply(check, m), m).find(
    (x) => x.combat,
  )!.combat!;
  expect(verdict(verdictFrame, "Cinematic")).toEqual([
    "Perfect guard",
    "Attack prevented",
  ]);
});
it("never anticipates a winning hit when the sixth check heals", () => {
  const s = duel(),
    p = s.players[0];
  p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
  for (const key of [53, 42]) {
    p.deck.push({ key, id: "last" + key });
    const old = play(s, strike(), pass),
      revealed = apply(old, { kind: "reveal" });
    expect(kinds(old, revealed, { kind: "reveal" })).not.toContain("final");
    if (key === 53) {
      const a = apply(revealed, { kind: "power", slot: 1 }),
        m = { kind: "heal", slot: 0 } as const,
        b = apply(a, m);
      expect(b.players[0].damage).toHaveLength(5);
      expect(b.winner).toBeUndefined();
      expect(kinds(a, b, m)).toEqual(["repair"]);
      expect(kinds(a, b, m)).not.toContain("final");
    } else {
      const b = apply(revealed, { kind: "collect" });
      expect(b.phase).toBe("over");
      expect(kinds(revealed, b, { kind: "collect" }).at(-1)).toBe("final");
    }
  }
});
it("groups one public grant then separates the next and ignores a replacement", () => {
  const [a, b] = scene("buff");
  expect(kinds(a, b).filter((x) => x === "power")).toHaveLength(1);
  grant(b.players[0].field[2]!, 2, b.players[0].field[1]!, "Skill");
  expect(kinds(a, b).filter((x) => x === "power")).toHaveLength(2);
  b.players[0].field[1]!.id = "replacement";
  expect(kinds(a, b)).not.toContain("source");
});
it("retires the replaced copy before landing an identical Ally once", () => {
  const a = duel();
  a.active = 0;
  a.phase = "main";
  a.players[0].field[2] = ready({ key: 42, id: "old-copy" });
  a.players[0].hand.push({ key: 42, id: "new-copy" });
  const move = { kind: "deploy", id: "new-copy", slot: 2 } as const;
  const b = apply(a, move);
  const run = plan(a, b, move);
  expect(run.steps.map(x => x.kind).slice(0, 2)).toEqual(["retire", "call"]);
  expect([...run.played.owned]).toEqual(["old-copy", "new-copy"]);
  expect(b.players[0].drop.at(-1)?.id).toBe("old-copy");
  expect(b.players[0].field[2]?.id).toBe("new-copy");
});
it("lands the summoned card once before presenting its on-place decision", () => {
  const a = duel();
  a.active = 0;
  a.phase = "main";
  const p = a.players[0];
  p.damage = p.deck.splice(0, 2).map(c => ({ ...c, up: true }));
  p.hand.push({ id: "new-ally", key: 2 });
  const move = { kind: "deploy", id: "new-ally", slot: 2 } as const;
  const b = apply(a, move);
  expect(b.steps[0]?.kind).toBe("retire");
  for (const mode of presentations) {
    const result = plan(a, b, move, mode);
    expect(result.steps.map(s => s.kind)).toContain("call");
    expect(result.played.owned.has(move.id)).toBe(true);
    expect(plan(b, b, move, mode, []).steps.map(s => s.kind)).not.toContain("call");
  }
});
it("distinguishes a public hand ride without transmitting the hidden index or identity", () => {
  const a = duel();
  a.active = 0;
  a.phase = "ride";
  a.players[0].field[1] = ready({ id: "old", key: 2 });
  const m = { kind: "handRide", id: "private-rider" } as const;
  a.players[0].hand.push({ id: m.id, key: 1 });
  const b = apply(a, m),
    rows = publicEvents(a, b, m);
  expect(JSON.stringify(rows)).not.toMatch(/private-|handIndex|sourceId/);
  for (const who of [0, 1] as const) {
    const old = project(a, who).state,
      after = project(b, who).state;
    const events = rows.map((r) => ({
      ...r,
      seat: r.seat === who ? (0 as const) : (1 as const),
    }));
    expect(
      cardMotions(old, after, events).filter((x) => x.kind === "ride"),
    ).toHaveLength(1);
    const p = plan(old, after, m, "Cinematic", events);
    expect(p.steps.find((x) => x.kind === "ride")?.ms).toBe(2650);
    expect(p.played.owned.size).toBe(2);
  }
});
it("keeps boosted declaration separate from the final impact", () => {
  const a = duel();
  a.players[1].field[3] = ready({ id: "rear", key: 42 });
  const m = { ...strike(), boost: true },
    b = apply(a, m),
    p = plan(a, b, m);
  expect(p.steps[0].kind).toBe("declare");
  expect(p.steps.some((x) => x.kind === "contact")).toBe(false);
  expect(p.played.owned).toEqual(new Set(["sage", "rear"]));
});
it("follows actual retirements across a boss payment in three selections", () => {
  let a = duel();
  a.phase = "main";
  a.active = 0;
  a.turn = 9;
  const p = a.players[0];
  p.field[1] = ready({ key: 4001, id: "boss" });
  for (const i of [0, 2, 3]) p.field[i] = ready({ key: 4045, id: "cost" + i });
  p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
  const m = legal(a).find((x) => x.kind === "skill" && x.slot === 1)!;
  a = apply(a, m);
  for (const value of [2, 3, 0]) {
    const pick = { kind: "pick", value } as const;
    const b = apply(a, pick);
    expect(kinds(a, b, pick)).toContain("sacrifice");
    a = b;
  }
  expect(p.damage).toHaveLength(5);
  expect(a.players[0].drop).toHaveLength(3);
});
it("uses one flight for a Blitz and preserves its shield even in a guard batch", () => {
  const s = duel();
  s.players[0].hand.push({ key: 9106, id: "blitz" });
  const a = apply(s, strike()),
    m = { kind: "blitz", id: "blitz" } as const;
  const draft = apply(a, m),
    b = apply(draft, pass);
  const events = [
    ...publicEvents(a, draft, m),
    ...publicEvents(draft, b, pass),
  ];
  const p = plan(a, b, pass, "Cinematic", events);
  expect(p.played.owned.has("blitz")).toBe(true);
  expect(p.steps.filter((x) => x.kind === "blitz")).toHaveLength(1);
  expect(p.steps.find((x) => x.kind === "cost")).toBeUndefined();
});
it("maps anonymous draws without exposing the opponent's card", () => {
  const s = duel(),
    b = structuredClone(s),
    m = { kind: "main" } as const;
  b.players[0].hand.push(b.players[0].deck.pop()!);
  const events = publicEvents(s, b, m);
  expect(events.find((e) => e.transfer)?.transfer).toEqual({
    from: "deck",
    to: "hand",
    count: 1,
  });
  for (const who of [0, 1] as const) {
    const old = project(s, who).state,
      after = project(b, who).state;
    const motion = cardMotions(
      old,
      after,
      events.map((e) => ({ ...e, seat: who })),
    ).filter((x) => x.from.zone === "deck" && x.to.zone === "hand");
    expect(motion).toHaveLength(1);
    if (who) expect(motion[0].face).toBeUndefined();
    else expect(motion[0].face?.key).toBe(b.players[0].hand.at(-1)?.key);
  }
});
