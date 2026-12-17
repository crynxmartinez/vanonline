import { info, number, type Card } from "./cards";
import { blitzShield } from "./advanced";

import {
  apply,
  legal,
  type State,
  type Move,
  type SkillMove,
  type Seat,
} from "./game";

export function guardLabel(card: Card, perfectId?: string) {
  if (perfectId === card.id) return "Perfect";
  const shield =
    info(card).mechanic === "blitz" ? blitzShield : info(card).guard;
  return shield ? "+" + number(shield) : "0";
}

export function handGuardLabel(card: Card, moves: Move[]) {
  const options = moves.filter((m) => "id" in m && m.id === card.id);
  if (options.some((m) => m.kind === "sentinel")) return "Perfect";
  if (options.some((m) => m.kind === "guard" || m.kind === "blitz"))
    return guardLabel(card);
}

// Blitz goes to Drop immediately. Keep its place in the editable guard list.
export function guardianCards(s: State) {
  const cards = s.attack?.guards.slice() ?? [];
  const blitz = s.attack?.blitz;
  if (blitz) {
    const card = s.players[1 - s.active].drop.find((c) => c.id === blitz.id);
    if (card) cards.splice(blitz.index, 0, card);
  }
  return cards;
}

// Each copy has a distinct ID, even when several cards share a name.
// Keep the exact legal move for confirmation, including the original cycle index.
export class DiscardDraft {
  private readonly options = new Map<string, Move>();
  selected?: string;
  constructor(s: State, moves: Move[]) {
    for (const m of moves) {
      if (m.kind === "ride") this.options.set(m.id, m);
      else if (m.kind === "sentinel") this.options.set(m.discard, m);
      else if (m.kind === "skill" && m.effect === "cycle")
        this.options.set(s.players[0].hand[m.target].id, m);
      else throw Error("Expected a discard cost");
    }
    if (!moves.length || this.options.size !== moves.length)
      throw Error("Expected one discard cost per eligible card");
  }
  accepts(id: string) {
    return this.options.has(id);
  }
  toggle(id: string) {
    if (this.accepts(id)) this.selected = this.selected === id ? undefined : id;
  }
  get confirmed() {
    return this.selected ? this.options.get(this.selected) : undefined;
  }
}

// Replay from the untouched guard window so undo also restores discards, ordering and rested interceptors.
export class GuardDraft {
  private moves: Move[] = [];
  private readonly initial: State;
  constructor(s: State) {
    if (
      s.phase !== "guard" ||
      !s.attack ||
      s.attack.guards.length !== (s.attack.fixedGuards ?? 0)
    )
      throw Error("Expected a fresh guard window");
    this.initial = s;
  }
  add(move: Move) {
    if (
      !["guard", "sentinel", "intercept", "gGuard", "blitz"].includes(move.kind)
    )
      throw Error("Expected a guard");
    return this.update([...this.moves, move]);
  }
  get entries() {
    return this.moves;
  }
  remove(index: number) {
    if (!this.moves[index]) throw Error("No such guardian");
    return this.update(this.moves.filter((_, i) => i !== index));
  }
  clear() {
    return this.update([]);
  }
  get base() {
    return this.initial;
  }
  replace(moves: Move[]) {
    return this.update(moves.slice());
  }
  private update(moves: Move[]) {
    const next = moves.reduce(apply, this.initial);
    this.moves = moves;
    return next;
  }
}

// Bound only consecutive automatic operations. A real decision starts a new run.
export class AutomaticRun {
  private seen = new Set<string>();
  reset() { this.seen.clear(); }
  accept(s: State, move: Move) {
    const key = JSON.stringify([s.turn,s.phase,s.active,s.attack?.drive,s.attack?.damage,
      s.check?.id,s.secondary,s.effectDone,move.kind]);
    if (this.seen.size >= 64 || this.seen.has(key)) return false;
    this.seen.add(key);
    return true;
  }
}

export function automaticCheck(s: State) {
  if (s.steps.length) return;
  if (s.phase !== "drive" && s.phase !== "damage") return;
  const [next, alternative] = legal(s);
  if (alternative) return;
  if (next?.kind === "reveal" || next?.kind === "collect") return next;
  // Once Power was assigned, Draw has no remaining ordering choice.
  if (next?.kind === "drawTrigger" && s.secondary && s.check && info(s.check).trigger === "Draw") return next;
}

export function fieldChoice(moves: Move[], id: Seat, slot: number) {
  if (id !== 0) return;
  return moves.find(
    (m) =>
      (m.kind === "power" ||
        m.kind === "critical" ||
        m.kind === "stand" ||
        m.kind === "intercept") &&
      m.slot === slot,
  );
}

export function targetSide(m: SkillMove): Seat | undefined {
  return m.effect === "retire" && m.target >= 0 ? 1 : undefined;
}

// Field target, deck choice and payment all narrow the engine's legal moves.
// The cards themselves stay untouched until the player confirms.
export class SkillDraft {
  target?: number;
  paid: number[] = [];
  constructor(readonly moves: SkillMove[]) {}
  get side() {
    return targetSide(this.moves[0]);
  }
  get cost() {
    return this.moves[0].payment.length;
  }
  get needsTarget() {
    return this.side !== undefined && this.target === undefined;
  }
  get options() {
    return this.moves.filter(
      (m) => this.target === undefined || m.target === this.target,
    );
  }
  accepts(id: Seat, slot: number) {
    return this.side === id && this.moves.some((m) => m.target === slot);
  }
  togglePayment(i: number) {
    if (this.paid.includes(i)) this.paid = this.paid.filter((x) => x !== i);
    else if (
      this.paid.length < this.cost &&
      this.options.some((m) => m.payment.includes(i))
    )
      this.paid.push(i);
  }
  get confirmed() {
    if (this.needsTarget) return;
    return this.options.find(
      (m) =>
        m.payment.length === this.paid.length &&
        this.paid.every((i) => m.payment.includes(i)),
    );
  }
}

type StrideMove = Extract<Move, { kind: "stride" }>;
export class StrideDraft {
  readonly selected = new Set<string>();
  private readonly moves: StrideMove[];
  constructor(moves: Move[]) {
    this.moves = moves.filter((m): m is StrideMove => m.kind === "stride");
  }
  accepts(id: string) {
    return this.moves.some(
      (m) =>
        m.discard.includes(id) &&
        [...this.selected].every((key) => m.discard.includes(key)),
    );
  }
  toggle(id: string) {
    if (!this.selected.delete(id) && this.accepts(id)) this.selected.add(id);
  }
  get confirmed() {
    return this.moves.find(
      (m) =>
        m.discard.length === this.selected.size &&
        m.discard.every((id) => this.selected.has(id)),
    );
  }
}
