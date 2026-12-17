import { policy } from "./ai";
import { actor, apply, legal, type State } from "./game";
import { builtins } from "./workshop";

// The player opens. Their first three turns are 1, 3 and 5. Stop before
// the opponent plays turn 6 unless the player chooses to keep practicing.
function advance(state: State, full: boolean): State {
  let next = state;
  for (let i = 0; i < 180; i++) {
    if (next.phase === "over" || (!full && next.turn > 5) || actor(next) === 0)
      return next;
    next = apply(next, policy(next, 1, builtins[0].ride[3], "Adaptive"));
  }
  throw Error("The opponent could not finish this turn. Undo or reset the hand.");
}

// Holds local states only. No match record, progression or persistence hooks.
export class HandPractice {
  private history: State[] = [];
  state: State;
  full = false;

  constructor(deal: State, returned: string[]) {
    if (deal.phase !== "redraw" || deal.active || actor(deal))
      throw Error("Deal a new opening hand first.");
    const start = structuredClone(deal);
    for (const p of start.players)
      p.eligibilitySet = p.chainSet = p.supportSet = p.personaSet = p.roundTwo = p.approvedSet = true;
    const kept = apply(start, { kind: "redraw", ids: returned });
    // The same keep-all opponent as the opening-hand trial.
    this.state = advance(apply(kept, { kind: "redraw", ids: [] }), false);
  }

  get checkpoint() {
    return !this.full && this.state.turn > 5 && this.state.phase !== "over";
  }

  get canUndo() {
    return this.history.length > 0;
  }

  get moves() {
    return this.checkpoint || this.state.phase === "over" ? [] : legal(this.state);
  }

  play(index: number) {
    const move = this.moves[index];
    if (!move) throw Error("Choose an available practice action.");
    const next = advance(apply(this.state, move), this.full);
    if (this.history.length >= 32) this.history.shift();
    this.history.push(this.state);
    this.state = next;
  }

  undo() {
    const previous = this.history.pop();
    if (previous) this.state = previous;
  }

  continue() {
    if (!this.checkpoint) throw Error("Complete the third turn first.");
    this.state = advance(this.state, true);
    this.full = true;
  }
}
