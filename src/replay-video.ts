import { actor, applyRecorded, type State } from "./game";
import { reconstruct, type Run } from "./records";

export function videoName(run: Run) {
  return (
    "VanOnline-" +
    new Date(run.result!.finished)
      .toISOString()
      .slice(0, 19)
      .replace(/[T:]/g, "-") +
    ".webm"
  );
}

// The player and video export use the same replay validation and seek points.
export function replayIndex(run: Run, exporting = false) {
  const initial = reconstruct(run, 0);
  let state = initial;
  const points = new Map<number, State>([[0, initial]]);
  for (const [i, event] of run.events.entries()) {
    if (actor(state) !== event.seat) throw Error("Invalid recorded turn.");
    state = applyRecorded(state, event.move);
    if ((i + 1) % 16 === 0) points.set(i + 1, state);
  }
  if (
    exporting &&
    (!run.result ||
      (state.phase !== "over" && run.result.reason !== "Surrender") ||
      run.result.won !== (state.winner === 0))
  )
    throw Error(
      "This replay is incomplete or its result does not match the recorded moves.",
    );
  return { initial, points };
}

export const inReplayVideo =
  typeof window !== "undefined" &&
  !!window.frameElement?.hasAttribute("data-video-player");
