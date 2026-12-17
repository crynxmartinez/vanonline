import {
  actor,
  apply,
  legal,
  onlineMoves,
  type State,
  type Move,
} from "./game";

import { bossCosts } from "./approved-middle";

// Keep physical IDs until confirmation. Vent removes Soul entries and shifts indices.
export function payment(s: State) {
  const e = s.steps[0];
  if (
    actor(s) ||
    !e ||
    !(
      e.kind === "soul" ||
      (e.kind === "effect" && (e.mode === "flip" || e.mode === "vent"))
    ) ||
    (e.kind === "effect" && e.review === "alephVent") ||
    e.remaining < 2
  )
    return;
  const flip = e.kind === "effect" && e.mode === "flip";
  const zone = flip ? s.players[0].damage : s.players[0].soul;
  const choices = legal(s).flatMap((m) =>
    m.kind === "pick" && zone[m.value] ? [zone[m.value].id] : [],
  );
  if (choices.length < e.remaining) return;
  return { flip, choices, count: e.remaining, zone };
}
export function restorePayment(s: State, ids?: string[]) {
  if (!Array.isArray(ids) || !ids.length) return [];
  const p = payment(s);
  return p
    ? [...new Set(ids.filter((id) => p.choices.includes(id)))].slice(0, p.count)
    : [];
}
export function preparePayment(s: State, ids: string[]) {
  const p = payment(s);
  if (
    !p ||
    ids.length !== p.count ||
    restorePayment(s, ids).length !== ids.length
  )
    return;
  const events: { state: State; move: Move }[] = [];
  // Redacted steps have no continuation. The server applies these picks atomically.
  const step = s.steps[0];
  if (onlineMoves.has(s) && step?.kind === "effect" && step.approved) {
    const zone = p.zone.slice();
    for (const id of ids) {
      const value = zone.findIndex((c) => c.id === id);
      if (value < 0) return;
      events.push({ state: s, move: { kind: "pick", value } });
      if (!p.flip) zone.splice(value, 1);
    }
    return { state: s, events };
  }
  let state = s;
  for (const id of ids) {
    const e = state.steps[0];
    if (
      actor(state) ||
      !(
        e?.kind === "soul" ||
        (e?.kind === "effect" && e.mode === (p.flip ? "flip" : "vent"))
      ) ||
      e.remaining !== p.count - events.length
    )
      return;
    const index = (
      p.flip ? state.players[0].damage : state.players[0].soul
    ).findIndex((c) => c.id === id);
    const move = legal(state).find(
      (m) => m.kind === "pick" && m.value === index,
    );
    if (!move) return;
    events.push({ state, move });
    state = apply(state, move);
  }
  return { state, events };
}

// The whole ACT cost is known to its owner before activation. Keep instance
// IDs in this draft only. The server receives the original, ordered moves.
type Route = "flip" | "copy";
export function phantomAct(s: State, move: Move) {
  return (
    s.phase === "main" &&
    !s.steps.length &&
    move.kind === "skill" &&
    move.slot === 1 &&
    move.effect === "approved" &&
    s.players[actor(s)].field[1]?.key === 4001
  );
}
export class PhantomDraft {
  route?: Route;
  readonly resources: string[] = [];
  readonly allies: string[] = [];
  readonly routes: Route[];
  constructor(
    private base: State,
    private act: Move,
  ) {
    const program = bossCosts(base.players[actor(base)], 4001).program;
    this.routes =
      program === "chooseCost"
        ? ["flip", "copy"]
        : program === "flip:2"
          ? ["flip"]
          : program === "discardBoss"
            ? ["copy"]
            : [];
    if (this.routes.length === 1) this.route = this.routes[0];
  }
  choose(route: Route) {
    if (!this.routes.includes(route)) return;
    this.route = route;
    this.resources.length = this.allies.length = 0;
  }
  get count() {
    return this.route === "copy" ? 1 : 2;
  }
  get paid() {
    return this.resources.length === this.count;
  }
  get ready() {
    return this.paid && this.allies.length === 3;
  }
  eligible(kind: Route | "ally", i: number) {
    const p = this.base.players[actor(this.base)];
    if (kind === "ally") return this.paid && i !== 1 && !!p.field[i];
    return (
      this.route === kind &&
      (kind === "flip" ? !!p.damage[i]?.up : p.hand[i]?.key === 4001)
    );
  }
  toggle(kind: Route | "ally", i: number) {
    if (!this.eligible(kind, i)) return;
    const p = this.base.players[actor(this.base)];
    const id = (
      kind === "ally" ? p.field[i]! : kind === "flip" ? p.damage[i] : p.hand[i]
    ).id;
    const selected = kind === "ally" ? this.allies : this.resources;
    const index = selected.indexOf(id);
    if (index >= 0) selected.splice(index, 1);
    else if (selected.length < (kind === "ally" ? 3 : this.count))
      selected.push(id);
    if (!this.paid) this.allies.length = 0;
  }
  prepare(s: State) {
    if (s !== this.base || !this.ready || !phantomAct(s, this.act)) return;
    const p = s.players[actor(s)];
    const order = [
      ...(this.routes.length === 2 ? [this.route === "copy" ? 1 : 0] : []),
      ...this.resources.map((id) =>
        (this.route === "copy" ? p.hand : p.damage).findIndex(
          (c) => c.id === id,
        ),
      ),
      ...this.allies.map((id) => p.field.findIndex((c) => c?.id === id)),
    ];
    const moves: Move[] = [
      this.act,
      ...order.map((value) => ({ kind: "pick" as const, value })),
    ];
    let state = s;
    const events: { state: State; move: Move }[] = [];
    for (const move of moves) {
      events.push({ state, move });
      if (!onlineMoves.has(s)) {
        state = apply(state, move);
        if (state.phase === "over") break;
      }
    }
    return { state, events };
  }
}
