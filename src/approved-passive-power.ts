import { info, type Card } from "./cards";
import type { State, Seat, Player, Unit } from "./game";
import { occupied, has, hasPair, named } from "./expansion-power";

const permanentLinks: Record<number, [number, number]> = {
  4001: [4024, 1],
  4008: [4019, 1],
  4012: [4056, 1],
  4016: [4064, 1],
  4018: [4072, 1],
  4048: [4026, 2],
  4056: [4031, 2],
  4064: [4037, 2],
  4072: [4039, 2],
  4077: [4041, 2],
  5004: [4001, 2],
  5005: [4, 2],
  7002: [7011, 1],
  7011: [7024, 1],
  7024: [7015, 1],
};
function fromSoul(u: Unit) {
  return u.approvedData?.origin === "soul" || !!u.approvedData?.fromSoul;
}
const noStandingAllies = (p: Player) =>
  occupied(p).every((j) => p.field[j]!.rest);
const count = (p: Player, key: number) =>
  occupied(p).filter((j) => p.field[j]!.key === key).length;
const raizers = (p: Player) => p.soul.filter((c) => named(c, "Raizer")).length;
import { hasTag } from "./eligibility";
export const chimera = (u: Card | null) =>
  !!u && !!info(u) && hasTag(info(u),"Chimera");
export const handChimera = (u: Unit) =>
  chimera(u) && u.approvedData?.origin === "hand";
export function approvedCritical(p: Player, i: number) {
  if (i !== 1) return 0;
  switch (p.field[1]!.key) {
    case 5002:
      return +has(p, 2, 4024);
    case 6001:
      return +(raizers(p) >= 4);
    case 6006:
      return +!occupied(p).length;
    default:
      return 0;
  }
}
export function canBoost(p: Player, front: number, booster: Card) {
  return (
    info(booster).grade < 2 ||
    (p.approvedSet && booster.key === 2056 && p.field[front]?.key === 2)
  );
}
// These grants are recalculated from public card positions even when the source is Rested.
export function approvedAuras(
  p: Player,
  i: number,
  add: (source: string, n: number) => void,
) {
  const u = p.field[i]!;
  const adjacent = p.field[(i + 3) % 6];
  if (i < 3 && p.field[1]?.key === 6004 && occupied(p).length >= 4)
    add("Golden Beast Tamer · front row", 3);
  if (adjacent && (i + 3) % 6 !== 1) {
    if (u.key === 2 && adjacent.key === 44) add("Wingal · same column", 5);
    if (u.key === 7004 && adjacent.key === 7005) add("Perla · same column", 5);
  }
  if (i !== 1 && named(u, "Beast Tamer") && has(p, 3014)) {
    const sources = p.field.filter((c) => c?.key === 3027).length;
    if (sources) add("Barking Manticore · Beast Tamer", 5 * sources);
  }
}

export function approvedContinuous(s: State, seat: Seat, i: number) {
  const p = s.players[seat],
    q = s.players[1 - seat],
    u = p.field[i]!,
    k = u.key,
    persona = i === 1;
  if (persona) {
    const link = permanentLinks[k];
    if (link && has(p, link[0])) return link[1];
    if (k === 5002 && has(p, 2, 4024)) return 2;
  } else {
    if (k === 3074 && p.soul.length >= 6) return 5;
    if (k === 4023 && occupied(p).length >= 4) return 3;
    if (
      (k === 6027 && i === 0 && p.field[2]?.key === 6028) ||
      (k === 6028 && i === 2 && p.field[0]?.key === 6027)
    )
      return 5;
    if (k >= 7030 && k <= 7033 && count(p, k === 7033 ? 7030 : k + 1)) return 3;
  }
  if (s.active !== seat) return 0;
  if (persona) {
    switch (k) {
      case 39:
        return noStandingAllies(q) ? 5 : 0;
      case 2007:
        return !p.soul.length ? 5 : 0;
      case 2013:
        return p.drop.some((c) => c.key === 2013) ? 5 : 0;
      case 3002:
        return p.soul.length;
      case 4004:
        return (
          new Set(
            p.soul.filter((c) => named(c, "Enigman")).map((c) => info(c).name),
          ).size * 5
        );
      case 4005:
        return has(p, 4016) ? 5 : 0;
      case 4006:
        return has(p, 4018) ? 5 : 0;
      case 6002:
        return p.personaSet &&
          p.field[0]?.key === 6027 &&
          p.field[2]?.key === 6028
          ? 5
          : 0;
      case 4020:
        return p.personaSet ? 0 : (count(p, 4081) + count(p, 4082)) * 2;
      case 6001:
        return Math.min(raizers(p) * 3, 12);
      case 6006:
        return occupied(p).length ? 0 : 10;
    }
  } else {
    switch (k) {
      case 38:
        return p.drop.some((c) => c.key === 38) ? 5 : 0;
      case 60:
        return u.approvedData?.stood ? 5 : 0;
      case 77:
        return p.drop.length + (p.supportTurn?.dropCalls ?? 0) >= 10 ? 5 : 0;
      case 2016:
        return p.field[i + 3]?.key === 2062 ? 5 : 0;
      case 2079:
        return i >= 3 ? 3 : 0;
      case 3028:
        return fromSoul(u) ? 5 : 0;
      case 3031:
        return has(p, 3014) ||
          (p.supportSet &&
            i >= 3 &&
            occupied(p).length >= 4 &&
            chimera(p.field[i - 3]))
          ? 5
          : 0;
      case 3044:
        return p.soul.length >= 6 ||
          (p.supportSet && p.soul.length >= 4 && count(p, 3022))
          ? 3
          : 0;
      case 3065:
        return p.soul.length >= 6 ? 5 : 0;
      case 4063:
        return noStandingAllies(q) ? 5 : 0;
      case 4081:
      case 4082:
        return 2 * (count(p, k) - 1);
      case 5051:
        return p.field.some((c) => c !== u && c?.key === 5051) ||
          occupied(p).filter((j) => info(p.field[j]!).grade === 0).length >= 2
          ? 3
          : 0;
      case 7024:
        return i >= 3 && named(p.field[1], "Riviere") ? 3 : 0;
    }
  }
  switch (k) {
    case 3005:
      return hasPair(p) ? 5 : 0;
    case 3014:
    case 3027:
      return has(p, 3014) ? 5 : 0;
    case 3019:
      return occupied(q).length <= 2 ? 5 : 0;
    case 3022:
      return p.soul.length >= 6 ? 5 : 0;
    case 3023:
      return p.soul.length >= 6 ? (named(p.field[1], "Amon") ? 5 : 3) : 0;
    case 6017:
      return [32, 6020].includes(p.field[i + 3]?.key ?? -1) ? 5 : 0;
  }
  return 0;
}

export function duringAttack(s: State, i: number, boost: boolean, to?: number) {
  const p = s.players[s.active],
    q = s.players[1 - s.active];
  switch (p.field[i]?.key) {
    case 9:
      return p.personaSet && i === 1 && to !== undefined && to !== 1 ? 10 : 0;
    case 5006:
      return p.personaSet && i === 1 && boost && count(p, 5006) > 0 ? 4 : 0;
    case 41:
      return p.hand.length > q.hand.length ? 5 : 0;
    case 2036:
    case 2070:
    case 4040:
    case 7010:
    case 7021:
      return boost ? 3 : 0;
    case 3066:
      return hasPair(p) ||
        (p.supportSet &&
          occupied(p).length === 5 &&
          p.field.some((c) => c && info(c).grade === 3))
        ? 5
        : 0;
    case 6008:
      return occupied(p).length > occupied(q).length ? 3 : 0;
    case 6011:
      return to === 1 && p.hand.length >= 4 ? 5 : 0;
  }
  return 0;
}
export function duringBoost(
  s: State,
  i: number,
  unboosted: number,
  to?: number,
) {
  const p = s.players[s.active],
    q = s.players[1 - s.active],
    front = p.field[i];
  if (!front) return 0;
  switch (p.field[i + 3]?.key) {
    case 55:
      return i === 1 && p.hand.length >= (p.supportTurn?.lookedTwo ? 3 : 4)
        ? 5
        : 0;
    case 80:
      return occupied(q).some((j) => j % 3 === i && q.field[j]!.rest) ? 3 : 0;
    case 3036:
      return hasPair(p) || (p.supportSet && count(p, 4081) && count(p, 4082))
        ? 5
        : 0;
    case 3045:
      return p.soul.length >= 6 ? (named(front, "Amon") ? 5 : 3) : 0;
    case 3052:
      return fromSoul(front) ||
        (p.supportSet &&
          handChimera(front) &&
          (!s.attack || s.attack.approvedData?.bicorn))
        ? 5
        : 0;
    case 3068:
      return p.soul.length + (p.supportTurn?.vented ?? 0) >= 6 ? 5 : 0;
    case 3081:
      return i === 1 && unboosted >= 14 ? 5 : 0;
    case 4038:
      return i === 1 &&
        occupied(q).filter(
          (j) => !p.supportSet || j < 3 || info(q.field[j]!).grade !== 2,
        ).length <= 2
        ? 5
        : 0;
    case 4065:
      return i === 1 && noStandingAllies(q) ? 5 : 0;
    case 4066:
      return to !== undefined && q.field[to]?.rest ? 3 : 0;
    case 4079:
      return info(front).grade === 3 && named(front, "Blau") ? 3 : 0;
    case 5042: {
      const cols = p.supportTurn?.powerColumns ?? 0;
      return i === 1 && p.soul.length >= 6 ? (cols & (cols - 1) ? 8 : 5) : 0;
    }
    case 5058:
      return i === 1 &&
        (p.hand.length > q.hand.length ||
          (p.supportSet &&
            p.field[1]?.key === 35 &&
            p.hand.length === q.hand.length))
        ? 5
        : 0;
    case 5071:
      return named(front, "Battle Sister") && p.hand.length >= 4 ? 3 : 0;
    case 7021:
      return 3;
  }
  return 0;
}
