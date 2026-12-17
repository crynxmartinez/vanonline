import { actor, apply, legal, onlineMoves, type State, type Move } from "./game";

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
    (e.kind==="effect" && e.review==="alephVent") ||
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
      events.push({state: s, move: {kind: "pick", value}});
      if (!p.flip) zone.splice(value, 1);
    }
    return {state:s, events};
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
