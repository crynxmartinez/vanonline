import { rideLines } from "./ride-lines";
import { info, type Card } from "./cards";
import { shuffle, type State, type Player, type Move, type Seat } from "./game";
import { approvedHook } from "./approved";
import { recordReveal } from "./reveals";
import type { Effect } from "./bt01";

export function onRide(s: State, seat: Seat, prev: Card, current: Card) {
  const p = s.players[seat];
  for (const [starter, one, two, boss] of rideLines) {
    const trade = prev.key === one && current.key === two;
    const recover = prev.key === two && current.key === boss;
    if (!trade && !recover) continue;
    if (!p.soul.some((c) => c.key === (trade ? starter : one))) return;
    if (
      trade
        ? !p.hand.length || !p.deck.length
        : !p.drop.some((c) => c.key === boss)
    )
      return;
    const name = info({ key: boss }).name;
    s.steps.push({
      kind: "effect",
      seat,
      key: prev.key,
      source: { id: prev.id, key: prev.key },
      optional: true,
      remaining: 1,
      mode: trade ? "discard" : "drop02",
      approved: {
        op: trade ? "link.trade" : "link.recover",
        boss,
        label: trade
          ? "Discard a card to search for " + name
          : "Return " + name + " from Drop to hand",
      },
    });
    return;
  }
}

export function choices(s: State, e: Effect): Move[] {
  const p = s.players[e.seat],
    d = e.approved!;
  const moves: Move[] = [];
  if (d.op === "link.trade")
    p.hand.forEach((_, value) => moves.push({ kind: "pick", value }));
  else {
    const zone = d.op === "link.recover" ? p.drop : p.deck;
    if (zone.some((c) => c.key === d.boss))
      moves.push({ kind: "pick", value: d.boss });
  }
  moves.push({ kind: "skip" });
  return moves;
}
export function label(e: Effect, value: number, p: Player) {
  return info(e.mode === "discard" ? p.hand[value] : { key: value }).name;
}
export function resolve(s: State, e: Effect, value?: number) {
  const p = s.players[e.seat],
    d = e.approved!;
  if (d.op === "link.trade") {
    if (value === undefined) return;
    const paid = p.hand.splice(value, 1)[0];
    p.drop.push(paid);
    s.log.push(info(e.source!).name + " · Discarded one card.");
    approvedHook(s, "discard", e.seat, -1, paid, e.source);
    if (!p.deck.some((c) => c.key === d.boss)) {
      s.seed = shuffle(p.deck, s.seed);
      return;
    }
    s.steps.unshift({
      ...e,
      mode: "search02",
      approved: {
        ...d,
        op: "link.search",
        label: "Search for " + info({ key: d.boss }).name,
      },
    });
    return;
  }
  const search = d.op === "link.search",
    zone = search ? p.deck : p.drop;
  if (value !== undefined) {
    const index = zone.findIndex((c) => c.key === d.boss);
    if (index < 0 || value !== d.boss)
      throw Error("Invalid ride line selection");
    const card = zone.splice(index, 1)[0];
    if (search) recordReveal(s, e.seat, e.key, card.key);
    p.hand.push(card);
    s.log.push(
      info(e.source!).name + " · Added " + info(card).name + " to hand.",
    );
  }
  if (search) s.seed = shuffle(p.deck, s.seed);
}
