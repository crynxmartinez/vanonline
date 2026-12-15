import type { Card } from "./cards";
import { actor, isPersonaRide, other, type Seat, type State } from "./game";

type Zone =
  | "deck"
  | "drop"
  | "hand"
  | "ride"
  | "field"
  | "damage"
  | "soul"
  | "g"
  | "orders"
  | "bound"
  | "guard"
  | "check"
  | "under"
  | "heart"
  | "mate";
export type Position = {
  seat: Seat;
  zone: Zone;
  index: number;
  hidden: boolean;
  rest: boolean;
};
export type CardMotion = {
  id: string;
  face?: Card;
  from: Position;
  to: Position;
  kind:
    | "call"
    | "ride"
    | "persona"
    | "stride"
    | "move"
    | "shift"
    | "rest"
    | "stand"
    | "flip"
    | "reveal";
};

// Only physical zones participate. Ride history and the Blitz receipt are references.
function positions(s: State) {
  const locations = new Map<string, { at: Position; face?: Card }>();
  for (const seat of [0, 1] as const) {
    const p = s.players[seat];
    function put(c: Card, zone: Zone, index = 0, hidden = false, rest = false) {
      locations.set(c.id, {
        at: { seat, zone, index, hidden, rest },
        face: hidden ? undefined : { id: c.id, key: c.key },
      });
    }
    for (const z of [
      "deck",
      "drop",
      "hand",
      "ride",
      "soul",
      "orders",
      "bound",
    ] as const)
      p[z].forEach((c, i) =>
        put(
          c,
          z,
          i,
          z === "deck" || z === "ride" || (z === "hand" && seat === 1),
        ),
      );
    p.g.forEach((c, i) => put(c, "g", i, !c.up));
    p.damage.forEach((c, i) => put(c, "damage", i, !c.up));
    p.field.forEach((c, i) => {
      if (!c) return;
      put(c, "field", i, false, c.rest);
      c.under?.forEach((unit) => put(unit, "under", i));
    });
    if (p.heart) put(p.heart, "heart", 1);
    if (p.mate) put(p.mate, "mate", 1);
    if (s.attack && seat === other(s.active))
      s.attack.guards.forEach((c, i) => put(c, "guard", i));
    if (s.check && seat === actor(s)) put(s.check, "check");
  }
  return locations;
}

function classify(
  before: State,
  after: State,
  from: Position,
  to: Position,
): CardMotion["kind"] | undefined {
  if (from.zone === to.zone && from.seat === to.seat) {
    if (from.hidden !== to.hidden) return "flip";
    if (to.zone === "damage" && from.index !== to.index) return "shift";
    if (
      to.zone === "hand" &&
      to.seat === 0 &&
      ((before.phase === "redraw" && after.phase !== "redraw") ||
        from.index !== to.index ||
        before.players[0].hand.length !== after.players[0].hand.length)
    )
      return "shift";
    if (from.zone === "field" && from.index !== to.index) return "move";
    if (from.rest !== to.rest) return to.rest ? "rest" : "stand";
    return;
  }
  if (to.zone === "check") return "reveal";
  if (to.zone === "field") {
    if (from.zone === "heart") return "move";
    if (to.index !== 1) return "call";
    if (from.zone === "g") return "stride";
    const prev = before.players[to.seat].field[1];
    return prev &&
      isPersonaRide(
        prev,
        after.players[to.seat].field[1]!,
        from.zone === "hand",
      )
      ? "persona"
      : "ride";
  }
  return "move";
}

export function cardMotions(before: State, after: State): CardMotion[] {
  const origins = positions(before);
  const changes: CardMotion[] = [];
  for (const [id, destination] of positions(after)) {
    const origin = origins.get(id);
    if (!origin) continue;
    const from = origin.at,
      to = destination.at;
    const kind = classify(before, after, from, to);
    if (!kind) continue;
    const face = destination.face ?? origin.face;
    changes.push({ id, from, to, kind, face });
  }
  return changes;
}
