import type { Card } from "./cards";
import type { Seat, State } from "./game";
import type { Effect } from "./bt01";

function option(seat: Seat, c: Card, op: string, label: string): Effect {
  return {
    kind: "effect",
    seat,
    key: c.key,
    source: { key: c.key, id: c.id },
    mode: "option",
    remaining: 1,
    optional: false,
    approved: { op, label },
  };
}

// Both the reviewed and the approved cards use these same continuations.
import {drawEffect} from "./effect-draw";
export function alephDraw(s: State, seat: Seat, c: Card) {
  const p = s.players[seat];
  const key = c.key === 14 ? 24 : c.key === 48 ? 14 : undefined;
  if (
    p.supportSet &&
    p.field[1]?.key === 5 &&
    p.drop.some((x) => x.key === key)
  ) {
    const e = option(
      seat,
      c,
      "alephMaterial",
      "Put a material into Soul or skip to draw",
    );
    e.optional = true;
    s.steps.unshift(e);
  } else if (p.deck.length) drawEffect(p);
}

export function discardOrBottom(s: State, seat: Seat, c: Card) {
  if (s.players[seat].hand.length)
    s.steps.unshift(
      option(
        seat,
        c,
        "discardOrBottom",
        "Discard or put a card on deck bottom",
      ),
    );
}
