import type { Card } from "./cards";
import type { Seat, State } from "./game";

const slides = ["G Zone", "Order", "Bind", "Ride Deck", "Soul"] as const;
export type Slide = (typeof slides)[number];
export type FieldZone = Slide | "Deck" | "Drop" | "Damage";

export function isSlide(name: string): name is Slide {
  return slides.some((zone) => zone === name);
}

export function isFieldZone(name: string): name is FieldZone {
  return (
    isSlide(name) || name === "Deck" || name === "Drop" || name === "Damage"
  );
}

// Null is a visible card back. The drawer and its detail view share this filter.
type ZoneCard = (Card & { up?: boolean }) | null;
export function zoneView(s: State, owner: Seat, zone: FieldZone) {
  const p = s.players[owner];
  const piles = {
    "G Zone": p.g,
    Order: p.orders,
    Bind: [...p.bound, ...(p.hiddenBind ?? []).map(() => null)],
    "Ride Deck": p.ride,
    Soul: p.soul,
    Deck: p.deck,
    Drop: p.drop,
    Damage: p.damage,
  };
  const count = piles[zone].length;
  let cards: ZoneCard[] = piles[zone];
  if (zone === "Deck") cards = [];
  else if (zone === "Ride Deck")
    cards = owner === 0 ? [...p.history, ...p.ride] : p.history;
  else if (zone === "Drop") cards = p.drop.slice().reverse();
  else if (owner === 1 && (zone === "G Zone" || zone === "Damage"))
    cards = piles[zone].map((card) => (card.up ? card : null));
  return { count, cards };
}
