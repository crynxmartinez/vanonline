import { expect, it } from "vitest";
import { policy } from "./ai";
import { apply } from "./game";
import { beginRun, reconstruct, record } from "./records";
import { builtins } from "./workshop";
import { replayFrames, videoName } from "./replay-video";

function match() {
  const run = beginRun(builtins[0], builtins[1], 1, 7);
  let s = reconstruct(run);
  for (let i = 0; i < 500 && s.phase !== "over"; i++) {
    const move = policy(s, 1);
    record(run, s, move);
    s = apply(s, move);
  }
  expect(s.phase).toBe("over");
  run.result = {
    won: s.winner === 0, turn: s.turn, finished: 1800000000000,
    reason: s.reason!, damage: s.players[0].damage.length,
  };
  return run;
}

it("exports the full recorded match, public battle verdicts and final damage without changing the save", () => {
  const r = match();
  const saved = JSON.stringify(r);
  const frames = [...replayFrames(r)];
  expect(frames).toHaveLength(r.events.length + 2);
  expect(frames[0].index).toBe(0);
  expect(frames.some(f => f.combat?.outcome)).toBe(true);
  expect(frames.at(-1)?.result).toBe(r.result!.won ? "VICTORY" : "DEFEAT");
  expect(frames.at(-1)?.players[0].damage).toBe(r.result!.damage);
  expect(frames.every(f => f.seconds > 0)).toBe(true);
  expect(JSON.stringify(r)).toBe(saved);
});

it("keeps private zones, names, deck lists and instance IDs out of exported frames", () => {
  const r = match();
  r.profile.name = r.setup.lists[0].name = "PRIVATE-MARKER";
  const raw = JSON.stringify([...replayFrames(r)]);
  expect(raw).not.toContain("PRIVATE-MARKER");
  expect(raw).not.toContain(r.setup.id);
  expect(raw).not.toMatch(/"(hand|deck|soul)":\[/);
  expect(raw).not.toContain('"id":');
  expect(videoName(r)).toMatch(/^VanOnline-[\d-]+\.webm$/);
});

it("handles surrender without a final move and rejects incomplete or invalid records", () => {
  const r = match();
  r.events = [];
  r.result!.won = false;
  r.result!.reason = "Surrender";
  expect([...replayFrames(r)].at(-1)?.result).toBe("DEFEAT");
  expect(() => [...replayFrames({ ...r, result: undefined })]).toThrow();
  const corrupt = match();
  corrupt.events.pop();
  expect(() => [...replayFrames(corrupt)]).toThrow(/incomplete/i);
  corrupt.events[0].seat = 1 - corrupt.events[0].seat;
  expect(() => [...replayFrames(corrupt)]).toThrow();
});
