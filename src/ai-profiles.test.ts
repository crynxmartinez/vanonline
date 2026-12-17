import { expect, it } from "vitest";
import { aiProfiles, bossPlan, policy } from "./ai";
import { bossKeys } from "./eligibility";
import { actor, apply, legal, ready } from "./game";
import { recommendations } from "./recommendations";
import { routePosition } from "./routes";
import { beginRun, reconstruct } from "./records";

it("documents every approved boss printing and excludes support", () => {
  for (const key of bossKeys) {
    const plan = bossPlan(key)!;
    expect(aiProfiles).toContain(plan.profile);
    for (const field of [plan.setup, plan.ride, plan.resources, plan.targets, plan.finish])
      expect(field.length).toBeGreaterThan(8);
  }
  expect(bossPlan(37)).toBeUndefined();
});

it("changes targets independently of difficulty and adapts at five damage", () => {
  const s = routePosition(5);
  for (const level of [0, 1, 2, 3]) {
    expect(policy(s, level, 7002, "Aggressive")).toMatchObject({ kind: "strike", to: 1 });
    expect(policy(s, level, 7002, "Control")).toMatchObject({ kind: "strike", to: 0 });
  }
  s.players[1].damage = s.players[1].deck.splice(0, 5).map(c => ({ ...c, up: false }));
  expect(policy(s, 2, 7002, "Adaptive")).toMatchObject({ kind: "strike", to: 1 });
});

it("uses the real payment prompt to spend a boss copy now or preserve it", () => {
  const s = routePosition(5);
  const p = s.players[0];
  p.field[1] = ready({ id: "boss", key: 3018 });
  p.hand[0] = { id: "spare", key: 3018 };
  p.soul.push(...p.deck.splice(0, 6));
  s.phase = "main";
  const activation = legal(s).find(m => m.kind === "skill" && m.slot === 1)!;
  const prompt = apply(s, activation);
  const save = policy(prompt, 2, 3018, "Defensive");
  const spend = policy(prompt, 2, 3018, "Aggressive");
  expect(apply(prompt, save).steps[0]).toMatchObject({ mode: "flip" });
  expect(apply(prompt, spend).steps[0]).toMatchObject({ mode: "discard" });
});

it.each(aiProfiles)("%s ignores hidden swaps and finishes six legal route battles", profile => {
  for (const [i, deck] of recommendations.entries()) {
    let s = routePosition(i);
    const anchor = deck.ride[3];
    const hidden = structuredClone(s);
    hidden.players[0].deck.reverse();
    const rival = hidden.players[1];
    rival.deck.reverse();
    [rival.hand[0], rival.deck[0]] = [rival.deck[0], rival.hand[0]];
    expect(policy(hidden, 2, anchor, profile)).toEqual(policy(s, 2, anchor, profile));
    const turn = s.turn;
    for (let n = 0; n < 240 && s.turn === turn && s.phase !== "over"; n++) {
      const move = policy(s, 2, actor(s) ? 4 : anchor, profile);
      s = apply(s, move);
    }
    expect(s.phase === "over" || s.turn > turn, "route " + anchor).toBe(true);
  }
});

it("plays each recommendation from opening through a result within a bounded move count", () => {
  for (const [i, deck] of recommendations.entries()) {
    const rival = recommendations[(i + 1) % recommendations.length];
    const run = beginRun(deck, rival, 2, 7400 + i);
    let s = reconstruct(run);
    for (let n = 0; n < 900 && s.phase !== "over"; n++) {
      const key = run.setup.lists[actor(s)].ride[3];
      s = apply(s, policy(s, 2, key, bossPlan(key)!.profile));
    }
    expect(s.phase, deck.name).toBe("over");
  }
}, 30000);
