import { compareBattle, power, unitCritical } from "./battle";
import { publicEvents, type PublicEvent } from "./events";
import { actor, applyRecorded, type State } from "./game";
import { reconstruct, type Run } from "./records";

export function videoName(run: Run) {
  return "VanOnline-" + new Date(run.result!.finished).toISOString().slice(0, 19)
    .replace(/[T:]/g, "-") + ".webm";
}

// The encoder receives public facts only. Never draw a saved hand or raw move.
function snapshot(state: State, index: number, rows: PublicEvent[], seconds: number,
  result?: string) {
  const players = ([0, 1] as const).map(seat => {
    const p = state.players[seat];
    return {
      damage: p.damage.length, up: p.damage.filter(c => c.up).length,
      hand: p.hand.length, deck: p.deck.length, soul: p.soul.length, drop: p.drop.length,
      field: p.field.map((u, slot) => u && ({
        key: u.key, rest: u.rest, power: power(state, seat, slot),
        critical: unitCritical(state, seat, slot),
      })),
    };
  });
  const verdict = rows.find(e => e.combat?.outcome)?.combat;
  const a = state.attack;
  const live = !verdict && a && state.phase !== "damage" &&
    state.players[state.active].field[a.from] && state.players[1-state.active].field[a.to]
    ? compareBattle(state) : undefined;
  const combat = verdict ?? (live && a ? {
    from: a.from, to: a.to, attack: live.attack, defense: live.defense,
    shield: live.shield, outcome: undefined,
  } : undefined);
  return {
    index, seconds, players, rows, result, turn: state.turn, phase: state.phase,
    active: state.active, check: state.check?.key, combat,
  };
}
export type ReplayFrame = ReturnType<typeof snapshot>;

export function* replayFrames(run: Run) {
  if (!run.result) throw Error("Finish the match before exporting a video.");
  let state = reconstruct(run, 0);
  yield snapshot(state, 0, [], 1.5);
  for (const [i, e] of run.events.entries()) {
    if (actor(state) !== e.seat) throw Error("Invalid recorded turn.");
    const next = applyRecorded(state, e.move);
    const rows = publicEvents(state, next, e.move);
    const seconds = rows.some(r => r.combat?.outcome || r.kind === "reveal") ? 1.8
      : rows.some(r => r.key) ? 1.25 : rows.length ? 0.85 : 0.45;
    yield snapshot(next, i + 1, rows, seconds);
    state = next;
  }
  if ((state.phase !== "over" && run.result.reason !== "Surrender") ||
    run.result.won !== (state.winner === 0))
    throw Error("This replay is incomplete or its result does not match the recorded moves.");
  yield snapshot(state, run.events.length, [], 3, run.result.won ? "VICTORY" : "DEFEAT");
}
