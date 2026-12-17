import { info, type Card } from "./cards";
import { chains, soulBonus, thresholds } from "./expansion-skills";
import type { Player, State, Seat, Unit } from "./game";
import { approvedContinuous, approvedCritical } from "./approved-passive-power";
export const occupied = (p: Player) =>
  [0, 2, 3, 4, 5].filter((i) => p.field[i]);
export const named = (c: Card | null | undefined, name: string) =>
  !!c && info(c).name.toLowerCase().includes(name.toLowerCase());
export const has = (p: Player, ...keys: number[]) =>
  keys.every((key) => p.soul.some((c) => c.key === key));
const countRaizers = (p: Player) =>
  p.soul.filter((c) => named(c, "Raizer")).length;
export const hasPair = (p: Player) =>
  p.field.filter((c) => c && info(c).grade === 3).length >= 2;
const mixed = (p: Player, u: Unit) =>
  p.field.some((c) => c && info(c).nation !== info(u).nation);
export function restrained(p: Player, i: number) {
  const u = p.field[i]!;
  if (p.approvedSet)
    return (u.key === 3021 && !p.soul.length && !u.approvedData?.personaChosen) || (u.key === 6034 && i === 1);
  return (
    !u.released &&
    ([3021, 6004].includes(u.key) ||
      (u.key === 6034 && i === 1) ||
      (u.key === 6006 && (i !== 1 || !!occupied(p).length)))
  );
}
export function ongoing(s: State, seat: Seat, i: number) {
  if (s.players[seat].approvedSet) return approvedContinuous(s, seat, i);
  const p = s.players[seat],
    q = s.players[1 - seat],
    u = p.field[i]!,
    k = u.key,
    own = s.active === seat,
    v = i === 1;
  let n = 0;
  if (own && p.field[1]?.key === 6004 && i < 3 && !v) n += 3;
  if (k < 3000) return n;
  const link = soulBonus.get(k);
  if (v && link && has(p, link[0])) n += link[1];
  if ([5001, 5004, 5005, 5009, 6002].includes(k) && mixed(p, u)) n -= 2;
  if (
    (k === 3006 && !has(p, 3007, 3073, 3039)) ||
    (k === 3018 && !has(p, 3064, 3067, 3037))
  )
    n -= 2;
  if (k === 5002 && v && has(p, 2, 4024)) n += 2;
  if ([5007, 5008].includes(k) && v && p.soul.length >= 8) n++;
  if (k === 6001 && !p.field.some((c) => c !== u && named(c, "Raizer"))) n -= 2;
  if (
    (k === 6027 && i === 0 && p.field[2]?.key === 6028) ||
    (k === 6028 && i === 2 && p.field[0]?.key === 6027)
  )
    n += 3;
  if (
    !v &&
    k >= 7030 &&
    k <= 7033 &&
    occupied(p).some((j) => p.field[j]!.key === (k === 7033 ? 7030 : k + 1))
  )
    n += 3;
  const chain = chains.find((row) => row[4] === k);
  if (chain && ![chain[2], chain[3]].includes(p.field[1]!.key)) n -= 5;
  if (!own) return n;
  if (k === 3002 && v)
    n += p.soul.filter((c) => info(c).nation === info(u).nation).length;
  if (([3014, 3031].includes(k) || (k === 3027 && v)) && has(p, 3014)) n += 3;
  if ([3023, 3045, 3065, 3068].includes(k) && p.soul.length >= 6) n += 3;
  if (k === 4020 && v)
    n += occupied(p).filter((j) =>
      [4081, 4082].includes(p.field[j]!.key),
    ).length;
  if (k === 4063 && q.field.every((c) => !c || c.rest)) n += 3;
  if (!v && [4081, 4082].includes(k))
    n += p.field.filter((c) => c !== u && c?.key === k).length;
  if (k === 6001 && v) n += 3 * countRaizers(p);
  if (k === 6006 && v && !occupied(p).length) n += 10;
  if (
    [6003, 6017].includes(k) &&
    [32, 6020].includes(p.field[i + 3]?.key ?? -1)
  )
    n += k === 6003 ? 8 : 6;
  if (
    (((k === 7001 || k === 7003) && v) || k === 7012) &&
    occupied(p).length >= 4
  )
    n += 3;
  return n;
}
export function extraCritical(p: Player, i: number) {
  if (p.approvedSet) return approvedCritical(p, i);
  if (i !== 1) return 0;
  switch (p.field[1]!.key) {
    case 5002:
      return +has(p, 2, 4024);
    case 6001:
      return +(countRaizers(p) >= 4);
    case 6006:
      return +!occupied(p).length;
    default:
      return 0;
  }
}
export function boostBonus(s: State, i: number) {
  const p = s.players[s.active],
    q = s.players[1 - s.active],
    k = p.field[i + 3]?.key,
    f = p.field[i]?.key;
  if (i === 1) {
    if (f === 3021) return 5;
    if (f === 4040) return 3;
    if (
      (k === 4038 && occupied(q).length <= 2) ||
      (k === 4057 && p.damage.length >= 4) ||
      (k === 4065 && q.field.every((u) => !u || u.rest)) ||
      (k === 5042 && p.soul.length >= 6) ||
      (k === 5058 && p.hand.length > q.hand.length)
    )
      return 4;
  }
  if ((k === 3036 && hasPair(p)) || k === 6020 || k === 6033) return 3;
  if ((k === 4047 && f === 4024) || (k === 5050 && f === 5024)) return 4;
  return 0;
}
export function attackBonus(s: State, i: number, to?: number) {
  const p = s.players[s.active],
    q = s.players[1 - s.active],
    k = p.field[i]?.key ?? 0;
  if (
    ([3005, 3066].includes(k) && hasPair(p)) ||
    ([3019, 3077].includes(k) && occupied(q).length <= 2) ||
    (k === 5025 && occupied(p).length >= 3) ||
    (k === 6010 && occupied(p).length > occupied(q).length)
  )
    return 3;
  if (
    i !== 1 &&
    (([5014, 5015, 5018].includes(k) && named(p.field[1], "Blaster")) ||
      (k === 5038 && named(p.field[1], "Overlord")) ||
      (k === 5069 && p.soul.length >= 6))
  )
    return 3;
  if (
    chains.some((row) => row[4] === k) ||
    (to === 1 &&
      ((k === 4010 && i !== 1) || (k === 4018 && i === 1) || k === 5021))
  )
    return 2;
  return 0;
}
export function thresholdCritical(key: number, value: number) {
  return key !== 4012 && key !== 4027 && value >= thresholds[key] ? 1 : 0;
}
