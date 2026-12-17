import { compareBattle } from "./battle";
import { info } from "./cards";
import { other, type State, type Seat } from "./game";
import type { CardMotion } from "./motion";

export function lastStandSeats(s: State) {
  return ([0, 1] as const).filter(
    (seat) => s.phase !== "over" && s.players[seat].damage.length === 5,
  );
}

// A Heal and its Power can be assigned in either order. Remember a verified
// move only for its exact intermediate snapshot, never in saved rules state.
const healedFirst = new WeakMap<State, string>();
const impacted = new WeakMap<State, string>();
const reversals = new WeakSet<State>();

export function strainedGuard(s: State) {
  return s.phase === "drive" && reversals.has(s);
}

export function fractureVisible(s: State) {
  const id = s.players[other(s.active)].field[1]?.id;
  return (
    s.phase === "damage" &&
    s.attack?.to === 1 &&
    !!id &&
    (!impacted.has(s) || impacted.get(s) === id)
  );
}

function crossing(before: State, after: State) {
  const a = before.attack;
  if (
    before.phase !== "drive" ||
    !before.check ||
    !info(before.check).trigger ||
    !a ||
    a.blocked ||
    (!a.guards.length && !a.blitz) ||
    !after.attack ||
    after.attack.blocked ||
    before.active !== after.active ||
    !after.players[after.active].field[a.from] ||
    !after.players[other(after.active)].field[a.to]
  )
    return;
  const old = compareBattle(before),
    next = compareBattle(after);
  if (
    old.attack < old.defense &&
    next.attack >= next.defense &&
    next.attack > old.attack
  )
    return {
      attack: next.attack,
      defense: next.defense,
      source: before.check.key,
      from: old.attack,
    };
}

export function damagePulse(before: State, after: State) {
  const seat = other(after.active),
    index = after.players[seat].damage.length;
  if (
    after.phase === "damage" &&
    after.attack?.to === 1 &&
    after.check &&
    before.check?.id !== after.check.id &&
    index < 6
  )
    return { seat, index };
}

export function personaFeedback(
  before: State,
  after: State,
  travel: readonly CardMotion[],
) {
  const seat = other(before.active),
    old = before.players[seat],
    now = after.players[seat];
  const id = old.field[1]?.id;
  const victim = before.phase === "damage" ? (impacted.get(before) ?? id) : id;
  // A snapshot can enter a different attacker's damage step directly.
  // Never carry the previous defender's fracture across that boundary.
  if (after.phase === "damage" && before.active === after.active && victim)
    impacted.set(after, victim);
  const same = victim && victim === now.field[1]?.id;
  const check =
    before.phase === "damage" && before.attack?.to === 1
      ? before.check
      : undefined;
  const landing =
    check &&
    travel.find(
      (m) =>
        m.from.seat === seat &&
        m.to.seat === seat &&
        m.from.zone === "check" &&
        m.to.zone === "damage" &&
        m.id === check.id,
    );
  const heal = check && info(check).trigger === "Heal";
  const removed =
    heal &&
    old.damage.length === 5 &&
    same &&
    travel.some(
      (m) =>
        m.from.seat === seat &&
        m.to.seat === seat &&
        m.from.zone === "damage" &&
        m.to.zone === "drop",
    );
  if (
    removed &&
    after.check?.id === check?.id &&
    after.effectDone &&
    now.damage.length === 4
  )
    healedFirst.set(after, check!.id);
  const saved =
    heal && same && (removed || healedFirst.get(before) === check!.id);
  const repair =
    landing && saved && after.phase !== "over" && now.damage.length === 5
      ? {
          seat,
          count: now.damage.length,
          remaining: after.phase === "damage" ? (after.attack?.damage ?? 0) : 0,
        }
      : undefined;
  const defeated =
    landing &&
    same &&
    after.phase === "over" &&
    after.winner === other(seat) &&
    old.damage.length === 5 &&
    now.damage.length === 6
      ? seat
      : undefined;
  const pulse = damagePulse(before, after);
  const reversal = crossing(before, after);
  if (
    after.phase === "drive" &&
    after.attack &&
    !after.attack.blocked &&
    (reversal || strainedGuard(before))
  ) {
    const c = compareBattle(after);
    if (c.attack >= c.defense) reversals.add(after);
  }
  const perfect = [before, after].some(
    (s) =>
      s.attack?.blocked &&
      !!s.attack.perfectId &&
      s.attack.guards.some((c) => c.id === s.attack!.perfectId),
  );
  return { repair, defeated, landing, pulse, perfect, reversal };
}
