import { lookBonus } from "./review-effects";
import type { State, Seat, SkillMove, Move, Player } from "./game";
import type { Card } from "./cards";
import type { Effect } from "./bt01";
import * as early from "./approved-early";
import * as middle from "./approved-middle";
import * as late from "./approved-late";
import * as guard from "./approved-passive";

const moduleFor = (key: number) =>
  key < 3000 ? early : key < 5000 ? middle : late;
const owner = (e: Effect) =>
  e.approved?.op.startsWith("guard.") ? guard : moduleFor(e.key);
export function approvedMoves(s: State, moves: Move[]) {
  early.mainMoves(s, moves);
  middle.mainMoves(s, moves);
  late.mainMoves(s, moves);
}
export function approvedActivate(s: State, m: SkillMove, c: Card) {
  moduleFor(c.key).activate(s, m, c);
}
export function approvedHook(
  s: State,
  kind: string,
  seat: Seat,
  slot: number,
  c: Card,
  prev?: Card,
) {
  const p = s.players[seat];
  if (!p.approvedSet) return;
  if (kind === "look") lookBonus(p);
  const u = p.field[slot];
  if (kind === "stand" && u) (u.approvedData ??= {}).stood = true;
  early.hook(s, kind, seat, slot, c, prev);
  middle.hook(s, kind, seat, slot, c, prev);
  late.hook(s, kind, seat, slot, c, prev);
}
export function approvedChoices(s: State, e: Effect) {
  const result = owner(e).choices(s, e);
  return result.length ? result : [{ kind: "skip" } as const];
}
export function approvedResolve(
  s: State,
  e: Effect,
  value?: number,
  copy?: string,
) {
  owner(e).resolve(s, e, value, copy);
}
export function approvedLabel(e: Effect, value: number, p: Player) {
  return (
    e.approved?.labels?.[value] ?? owner(e).label(e, value, p) ?? String(value)
  );
}
