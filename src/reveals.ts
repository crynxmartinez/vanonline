import type { State, Seat } from "./game";

// Only the two explicit public reveal rules record here. A private peek is never an event.
type Reveal = { seat: Seat; source: number; key: number };
export const publicReveals = new WeakMap<State, Reveal[]>();
export function recordReveal(
  state: State,
  seat: Seat,
  source: number,
  key: number,
) {
  const list = publicReveals.get(state) ?? [];
  list.push({ seat, source, key });
  publicReveals.set(state, list);
}
