import { rules } from "./legacy";
import type { Run } from "./records";
import type { Deck } from "./workshop";

// Local comparison key only. Never send a player's composition in public events.
export function versionOf(deck: Deck, setup?: Partial<Run["setup"]>) {
  const generation = setup
    ? [
        setup.roundTwo,
        setup.approvedSet,
        setup.personaSet,
        setup.supportSet,
        setup.chainSet,
        setup.eligibilitySet,
      ]
        .map(NumberOrZero)
        .join("")
    : "111111";
  const counts = new Map<number, number>();
  for (const [k, n] of deck.units) counts.set(k, (counts.get(k) ?? 0) + n);
  return JSON.stringify([
    setup?.format ?? rules.version,
    setup ? setup.timing ?? 1 : 2,
    generation,
    deck.nation,
    deck.ride,
    [...counts].sort(([a], [b]) => a - b),
    [...deck.g].sort((a, b) => a - b),
  ]);
}
function NumberOrZero(enabled?: boolean) {
  return enabled ? 1 : 0;
}
