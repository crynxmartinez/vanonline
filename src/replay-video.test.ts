import { expect, it } from "vitest";
import { policy } from "./ai";
import { apply } from "./game";
import { beginRun, reconstruct, record } from "./records";
import { builtins } from "./workshop";
import { replayIndex, videoName } from "./replay-video";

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
    won: s.winner === 0,
    turn: s.turn,
    finished: 1800000000000,
    reason: s.reason!,
    damage: s.players[0].damage.length,
  };
  return run;
}

it("indexes the exact same decisions for export and playback without altering the save", () => {
  const run = match();
  const saved = JSON.stringify(run);
  const video = replayIndex(run, true);
  expect(video).toEqual(replayIndex(run));
  expect(video.points.get(16)).toEqual(reconstruct(run, 16));
  expect(videoName(run)).toMatch(/^VanOnline-[\d-]+\.webm$/);
  expect(JSON.stringify(run)).toBe(saved);
});

it("handles surrender and rejects incomplete or invalid records", () => {
  const r = match();
  const corrupt = structuredClone(r);
  corrupt.events.pop();
  expect(() => replayIndex(corrupt, true)).toThrow(/incomplete/i);
  corrupt.events[0].seat = 1 - corrupt.events[0].seat;
  expect(() => replayIndex(corrupt, true)).toThrow(/turn/i);
  r.events = [];
  r.result!.won = false;
  r.result!.reason = "Surrender";
  expect(replayIndex(r, true).points.size).toBe(1);
  expect(() => replayIndex({ ...r, result: undefined }, true)).toThrow();
});
