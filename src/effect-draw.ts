import type { Player } from "./game";
// One transition only. Player instances are cloned for every committed move.
const draws = new WeakMap<Player, number>();
export function drawEffect(p: Player) {
  if (!p.deck.length) return;
  p.hand.push(p.deck.pop()!);
  draws.set(p, (draws.get(p) ?? 0) + 1);
}
export const effectDraws = (p: Player) => draws.get(p) ?? 0;
