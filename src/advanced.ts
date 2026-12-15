import { info, type Card } from "./cards";
import { canStride, canGGuard, stridePayments } from "./legacy";
import type { State, Move, Player, Unit } from "./game";

export type GCard = Card & { up: boolean };
export type AdvancedMove =
  | { kind: "stride"; discard: string[] }
  | { kind: "gGuard"; id: string; guardian: string }
  | { kind: "blitz"; id: string }
  | { kind: "order" | "limit"; id: string }
  | { kind: "legion" }
  | { kind: "generation"; id: string }
  | { kind: "dress"; id: string; slot: number }
  | { kind: "divine"; id: string };
export function strideMoves(s: State, p: Player, q: Player): AdvancedMove[] {
  if (
    !p.g.some((c) => info(c).mechanic === "stride" && !c.up) ||
    !canStride(info(p.field[1]!).grade, info(q.field[1]!).grade, s.openingGrade)
  )
    return [];
  return stridePayments(p.hand.map((c) => info(c).grade)).map((indices) => ({
    kind: "stride",
    discard: indices.map((i) => p.hand[i].id),
  }));
}
export function advancedChoices(s: State, p: Player, q: Player, moves: Move[]) {
  const v = p.field[1]!;
  if (s.phase === "guard") {
    const guardian =
      p.g.some((c) => info(c).mechanic === "guardian" && !c.up) &&
      canGGuard(
        info(v).grade,
        info(q.field[1]!).grade,
        p.g.filter((c) => info(c).mechanic === "guardian" && c.up).length,
      );
    for (const c of p.hand) {
      if (guardian && info(c).trigger === "Heal")
        for (const g of p.g)
          if (!g.up && info(g).mechanic === "guardian")
            moves.push({ kind: "gGuard", id: c.id, guardian: g.id });
      if (info(c).mechanic === "blitz" && !p.orderPlayed && info(v).grade >= 1)
        moves.push({ kind: "blitz", id: c.id });
    }
    return;
  }
  if (s.phase !== "main") return;
  for (const c of p.hand)
    if (
      info(c).mechanic === "order" &&
      !p.orderPlayed &&
      info(v).grade >= info(c).grade
    )
      moves.push({ kind: "order", id: c.id });
  for (const mantle of p.hand)
    if (info(mantle).mechanic === "dress" && info(v).grade >= 1)
      p.field.forEach((unit, slot) => {
        if (unit?.key === 42 && slot !== 1)
          moves.push({ kind: "dress", slot, id: mantle.id });
      });
  if (
    !p.divineUsed &&
    p.field.some((u) => u && info(u).mechanic === "dress" && u.under?.length)
  )
    for (const card of p.drop) moves.push({ kind: "divine", id: card.id });
  if (info(v).mechanic === "leader") {
    if (
      !v.sought &&
      !p.mate &&
      info(q.field[1]!).grade >= 3 &&
      p.drop.length >= 4
    )
      moves.push({ kind: "legion" });
    for (const d of p.damage) if (d.up) moves.push({ kind: "limit", id: d.id });
  }
  if (info(v).mechanic === "stride" && !v.generated && p.g.some((c) => !c.up))
    for (const g of p.g)
      if (!g.up) moves.push({ kind: "generation", id: g.id });
}
export function returnStride(p: Player) {
  if (!p.heart) return;
  const v = p.field[1]!;
  p.g.push({ id: v.id, key: v.key, up: true });
  p.field[1] = p.heart;
  p.heart = undefined;
}
export function advancedPower(
  p: Player,
  u: Unit,
  turn: boolean,
  add: (source: string, value: number) => void,
) {
  if (p.heart) add("Heart · " + info(p.heart).name, info(p.heart).power);
  if (turn)
    for (const c of p.orders)
      if (info(c).mechanic === "order") add(info(c).name, 1);
  if (
    info(u).mechanic === "partner" &&
    p.soul.some((c) => info(c).mechanic === "leader")
  )
    add("Crossride · leader in Soul", 2);
}
export const blitzShield = 5;
export function payGuard(
  p: Player,
  m: Extract<AdvancedMove, { kind: "blitz" | "gGuard" }>,
  a: NonNullable<State["attack"]>,
) {
  p.drop.push(
    ...p.hand.splice(
      p.hand.findIndex((c) => c.id === m.id),
      1,
    ),
  );
  if (m.kind === "blitz") {
    p.orderPlayed = true;
    a.blitz = { id: m.id, index: a.guards.length };
    a.shield += blitzShield;
    return;
  }
  const g = p.g.splice(
    p.g.findIndex((c) => c.id === m.guardian),
    1,
  )[0];
  a.guards.push(g);
  a.shield += info(g).guard;
}
export function labCard(key: number, id: string): Card {
  return { key, id: "lab-" + id };
}
export function exerciseBoard(s: State, key: number, ready: (c: Card) => Unit) {
  const [p] = s.players;
  s.turn = 7;
  s.phase = "main";
  s.openingGrade = 3;
  s.exercise = key;
  for (const [side, player] of s.players.entries()) {
    const [one, two, three] = player.ride.splice(0);
    player.soul.push(player.field[1]!, one, two);
    player.field[1] = ready(three);
    player.history.push(one, two, three);
    player.damage = player.deck.splice(0, 3).map((c) => ({ ...c, up: true }));
    player.drop.push(...player.deck.splice(0, 4));
    const take = (grade: number) =>
      player.deck.splice(
        player.deck.findIndex((c) => info(c).grade === grade),
        1,
      )[0];
    if (side) player.field[0] = ready(take(2));
    player.field[4] = ready(take(1));
  }
  p.hand.unshift(labCard(key, "sample"));
  s.log = ["Practice · " + info(p.hand[0]).name + ". Scripted position."];
  return s;
}
