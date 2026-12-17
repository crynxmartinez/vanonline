import {
  ongoing,
  attackBonus,
  boostBonus,
  extraCritical,
  thresholdCritical,
} from "./expansion-power";
import { info, rules, type Card } from "./cards";
import { advancedPower, blitzShield } from "./advanced";
import {
  approvedAuras,
  canBoost,
  duringAttack,
  duringBoost,
} from "./approved-passive-power";
import { previewAttack as previewEarly } from "./approved-early";
import { previewAttack as previewMiddle } from "./approved-middle";
import { previewAttack as previewLate } from "./approved-late";
import { interceptBonus } from "./approved-passive";

import type { State, Seat, Unit, Move, Player } from "./game";

export type Strike = Extract<Move, { kind: "strike" }>;
type Pairing = Pick<Strike, "from" | "to" | "boost">;
export type PowerLine = {
  source: string;
  amount: number;
  duration: string;
  sourceId?: string;
  unitId?: string;
};
export type Comparison = {
  attacker: string;
  target: string;
  attack: number;
  defense: number;
  attackLines: PowerLine[];
  defenseLines: PowerLine[];
  critical: number;
  blocked: boolean;
  shield: number;
};
export type Resolution = Comparison & {
  turn: number;
  seat: Seat;
  logIndex: number;
  outcome: "Perfect guard" | "Blocked" | "Hit" | "Ally retired";
  stood: boolean;
};

export function grant(
  unit: Unit,
  amount: number,
  origin: Card,
  reason: string,
) {
  unit.bonus += amount;
  (unit.effects ??= []).push({
    source: info(origin).name + " · " + reason,
    sourceId: origin.id,
    amount,
    duration: "This turn",
  });
}

const sum = (rows: PowerLine[]) => rows.reduce((n, r) => n + r.amount, 0);
const battle = "This battle";
export function sisterBonus(p: Player, guards: Card[] = []) {
  if (!p.roundTwo) return 0;
  const names = new Set(
    [...p.field, ...guards].flatMap((c) =>
      c && info(c).name.includes("Battle Sister") ? [info(c).name] : [],
    ),
  );
  return names.size >= 3 ? 5 : 0;
}
export function unitLines(s: State, id: Seat, i: number): PowerLine[] {
  const p = s.players[id],
    u = p.field[i];
  if (!u) return [];
  const rows: PowerLine[] = [
    {
      source: info(u).name,
      unitId: u.id,
      amount: info(u).power,
      duration: "Base power",
    },
    ...(u.effects ?? []),
  ];
  const add = (source: string, amount: number, duration = "While active") => {
    if (amount) rows.push({ source, amount, duration, unitId: u.id });
  };
  add(info(u).name + " · Continuous", ongoing(s, id, i));
  if (p.approvedSet && id === s.active) {
    approvedAuras(p, i, add);
    const a = s.attack;
    if (a?.from === i)
      add(
        info(u).name + " · attacking",
        duringAttack(s, i, a.boost, a.to),
        battle,
      );
    if (a?.boost && a.from + 3 === i)
      add(
        info(u).name + " · boosting",
        duringBoost(s, a.from, power(s, id, a.from), a.to),
        battle,
      );
  }
  if (
    id !== s.active &&
    i === 1 &&
    u.key === 6034 &&
    s.attack?.to === 1 &&
    !s.attack.boost
  )
    add("Striken · unboosted attack", 5, battle);
  if (id!==s.active && i===1 && s.attack?.approvedData?.imperial)
    add("Imperial Daughter",s.attack.approvedData.imperial,battle);
  // Older saves and exercises can carry a total without individual effects.
  add("Other bonus", u.bonus - sum(u.effects ?? []), "This turn");
  if (u.key === 6 && i === 1 && s.active === id && p.hand.length >= 4)
    add("Amaterasu · four or more in hand", 4);
  if (
    !p.approvedSet &&
    (p.roundTwo ? [2001] : [8, 20, 2001]).includes(u.key) &&
    !p.field.some((v) => v && v !== u && info(v).nation === info(u).nation)
  )
    add(info(u).name + " · only unit on your field", -2);
  if (
    !p.approvedSet &&
    u.key === 39 &&
    i === 1 &&
    s.active === id &&
    s.players[1 - id].field.every((v) => !v || v.rest)
  )
    add("Hell Spider · all opponents resting", 3);
  if (!p.approvedSet && i === 1 && id === s.active) {
    if (u.key === 2007 && !p.soul.length) add("CoCo · empty Soul", 3);
    if (u.key === 2013 && p.drop.some((x) => x.key === 2013))
      add("Nightmist · copy in Drop", 3);
  }
  if (u.key === 18)
    add(
      "Mocha · Battle Sisters",
      sisterBonus(p, id !== s.active ? s.attack?.guards : undefined),
    );
  if (
    p.roundTwo &&
    u.key === 21 &&
    i !== 1 &&
    id === s.active &&
    s.attack?.from === i &&
    s.attack.boost
  )
    add("Gallatin · Boosted", 3, battle);
  if (info(u).mechanic === "dress" && u.under?.length) add("overDress", 3);
  if (i === 1) advancedPower(p, u, s.active === id, add);
  if (i === 1 && s.active === id && u.key === 1) {
    const n = p.field.filter(
      (v, j) => j !== 1 && v && info(v).nation === "Keter Sanctuary",
    ).length;
    add(
      "Alfred · " + n + " " + (n === 1 ? "Ally" : "Allies") + " × 2K",
      2 * n,
      "Your turn · live count",
    );
  }
  if (s.active === id && s.attack?.from === i)
    add(info(u).name + " · attack effect", s.attack.attackBonus ?? 0, battle);
  return rows;
}
export const power = (s: State, id: Seat, i: number) =>
  sum(unitLines(s, id, i));
export function boostRestriction(s: State, i: number) {
  const f = s.players[s.active].field;
  if (i >= 3) return "Only front units can attack";
  if (!f[i + 3]) return "No Ally behind this unit";
  if (f[i + 3]!.rest) return "The booster is rested";
  if (!canBoost(s.players[s.active], i, f[i + 3]!))
    return "Boost requires grade 0 or 1";
  return "";
}
export function supportLines(
  s: State,
  i: number,
  to?: number,
  unboosted?: number,
): PowerLine[] {
  const f = s.players[s.active].field,
    rear = f[i + 3],
    front = f[i];
  // Committed boosters have already rested.
  if (!rear || !front || !canBoost(s.players[s.active], i, rear)) return [];
  const rows = unitLines(s, s.active, i + 3).map((line) => ({
    ...line,
    source: "Boost · " + line.source,
    duration: battle,
  }));
  if (!s.attack && s.players[s.active].approvedSet) {
    const amount = duringBoost(s, i, unboosted ?? power(s, s.active, i), to);
    if (amount)
      rows.push({
        source: "Boost · " + info(rear).name + " · boosting",
        unitId: rear.id,
        amount,
        duration: battle,
      });
  }
  return [...rows, ...boostSkillLines(s, i)];
}
// These are the extra skills that fire on boost, separate from the unit's power.
export function boostSkillLines(s: State, i: number): PowerLine[] {
  const field = s.players[s.active].field,
    front = field[i],
    rear = field[i + 3];
  if (!front || !rear) return [];
  const rows: PowerLine[] = [];
  if (s.players[s.active].approvedSet) {
    if (rear.key === 3045 && s.players[s.active].supportSet && s.players[s.active].soul.length >= 10)
      rows.push({
        source: info(rear).name + " · boosted unit",
        unitId: front.id,
        amount: 3,
        duration: battle,
      });
    if (rear.key === 27)
      rows.push({
        source: info(rear).name + " · boost skill",
        unitId: rear.id,
        amount: 3,
        duration: battle,
      });
    return rows;
  }
  if (
    (rear.key === 2062 && front.key === 2016) ||
    (rear.key === 31 && front.key === 30) ||
    (rear.key === 72 && front.key === 71) ||
    (rear.key === 44 && front.key === 2) ||
    (rear.key === 50 && front.key === 23)
  )
    rows.push({
      source: info(rear).name + " · pair bonus",
      unitId: rear.id,
      amount: 4,
      duration: battle,
    });
  if (
    i === 1 &&
    [2009, 2038].includes(front.key) &&
    info(front).nation === info(rear).nation
  )
    rows.push({
      source: info(front).name + " · boosted",
      unitId: front.id,
      amount: 3,
      duration: battle,
    });
  const extra = boostBonus(s, i);
  if (extra) {
    const source = [3021, 4040].includes(front.key) && i === 1 ? front : rear;
    rows.push({
      source: info(source).name + " · boost",
      unitId: source.id,
      amount: extra,
      duration: battle,
    });
  }
  if ([27, 32].includes(rear.key))
    rows.push({
      source: info(rear).name + " · boost skill",
      unitId: rear.id,
      amount: 3,
      duration: battle,
    });
  if (
    i === 1 &&
    rear.key === 55 &&
    (s.attack?.from === i
      ? s.attack.milk
      : s.players[s.active].hand.length >= 4)
  )
    rows.push({
      source: "Milk · four in hand on boost",
      unitId: rear.id,
      amount: 4,
      duration: battle,
    });
  return rows;
}
export const support = (s: State, i: number) => sum(supportLines(s, i));
export function strikeBonus(s: State, i: number, to?: number) {
  const p = s.players[s.active],
    key = p.field[i]?.key;
  if (p.approvedSet && (key ?? 0) >= 28) return 0;
  if (key === 2004 && i === 1 && to === 1) return 3;
  if (key === 33 && i === 1) return 5;
  if (!p.roundTwo && key === 18 && p.hand.length >= 4) return 3;
  if (p.roundTwo && key === 23 && i !== 1 && to !== undefined && to >= 3)
    return 3;
  if (
    (key === 41 || key === 68 || (key === 35 && i === 1)) &&
    p.hand.length > s.players[1 - s.active].hand.length
  )
    return 3;
  return attackBonus(s, i, to);
}
function attackLines(s: State, i: number, boost: boolean, to?: number) {
  const p = s.players[s.active],
    rows = unitLines(s, s.active, i);
  const bonus = s.attack ? 0 : strikeBonus(s, i, to);
  if (bonus)
    rows.push({
      source: info(p.field[i]!).name + " · attack effect",
      amount: bonus,
      duration: battle,
    });
  // The real declaration records this turn bonus on the attacker.
  if (!s.attack && p.approvedSet) {
    const amount =
      duringAttack(s, i, boost, to) +
      previewEarly(s, i, to ?? 1, boost) +
      previewMiddle(s, i, to ?? 1, boost) +
      previewLate(s, i, to ?? 1, boost);
    if (amount)
      rows.push({
        source: info(p.field[i]!).name + " · attack forecast",
        amount,
        duration: battle,
      });
  }
  if (!p.approvedSet && !s.attack && boost && p.field[i]?.key === 29)
    rows.push({
      source: info(p.field[i]!).name + " · Boosted",
      amount: 5,
      duration: "This turn",
    });
  if (
    !s.attack &&
    boost &&
    i === 1 &&
    !p.approvedSet &&
    p.field[1]?.key === 2070 &&
    p.field[4] &&
    info(p.field[4]).nation === info(p.field[1]).nation
  )
    rows.push({
      source: "Cannon Gear · boosted",
      amount: 2,
      duration: "This turn",
    });
  if (!s.attack && p.roundTwo && boost && p.field[i]?.key === 21 && i !== 1)
    rows.push({ source: "Gallatin · Boosted", amount: 3, duration: battle });
  if (boost) rows.push(...supportLines(s, i, to, sum(rows)));
  if (boost && s.attack?.from === i && s.attack.shadeBoost)
    rows.push({ source: "Evil Shade · boost", amount: 4, duration: battle });
  if (i === 1 && p.mate && !p.heart)
    rows.push({
      source: "Legion · " + info(p.mate).name,
      amount: info(p.mate).power,
      duration: battle,
    });
  return rows;
}
export const offense = (s: State, i: number, boost: boolean, to?: number) =>
  sum(attackLines(s, i, boost, to));
export const defense = (s: State) =>
  power(s, s.active === 0 ? 1 : 0, s.attack!.to) + s.attack!.shield;
export function interceptShield(p: Player, c: Card, boosted?: boolean) {
  if (p.approvedSet) return info(c).guard + interceptBonus(p, c, boosted);
  return (
    info(c).guard +
    ([2041, 2049, 2056, 2060, 2065, 2071, 4044, 5044, 7020].includes(c.key) &&
    info(c).nation === info(p.field[1]!).nation
      ? 5
      : 0)
  );
}
export function shieldLines(s: State): PowerLine[] {
  const a = s.attack;
  if (!a) return [];
  const rows: PowerLine[] = a.guards.map((c) => ({
    unitId: c.id,
    source:
      (c.id === a.perfectId
        ? "Perfect guard"
        : a.intercepts?.includes(c.id)
          ? "Intercept"
          : info(c).mechanic === "guardian"
            ? "G Guardian"
            : "Shield") +
      " · " +
      info(c).name,
    amount: a.intercepts?.includes(c.id)
      ? (s.players[1 - s.active].approvedSet
          ? info(c).guard
          : interceptShield(s.players[1 - s.active], c)) +
        (a.shieldBonuses?.[c.id] ?? 0)
      : info(c).guard + (a.shieldBonuses?.[c.id] ?? 0),
    duration: battle,
  }));
  if (a.blitz) {
    const card = s.players[1 - s.active].drop.find((c) => c.id === a.blitz!.id);
    rows.splice(a.blitz.index, 0, {
      unitId: card?.id,
      source: card ? "Blitz · " + info(card).name : "Blitz",
      amount: blitzShield,
      duration: battle,
    });
  }
  const rest = a.shield - sum(rows);
  if (rest)
    rows.push({ source: "Other shield", amount: rest, duration: battle });
  return rows;
}
// A pending attack bonus belongs to its attacker, never the booster or defender.
export function unitCritical(
  s: State,
  seat: Seat,
  slot: number,
  attacking = seat === s.active && s.attack?.from === slot,
) {
  const p = s.players[seat], unit = p.field[slot];
  if (!unit) return 0;
  // Majesty's Soul bonus is continuous on both turns. The other passive
  // Critical bonuses only apply during the controlling player's turn.
  const ownTurn = seat === s.active;
  let total = unit.critical;
  if (ownTurn || unit.key === 5002) total += extraCritical(p, slot);
  if (ownTurn && p.roundTwo && unit.key === 2 && slot === 1 && p.field.filter(Boolean).length >= 5)
    total++;
  if (!attacking) return total;
  if (p.approvedSet) return total + (s.attack?.approvedData?.critical ?? 0);
  if (slot !== 1) return total;
  return total + thresholdCritical(
    unit.key,
    s.attack ? (s.attack.threshold ? 100 : 0) : power(s, seat, slot),
  );
}
export function compareBattle(s: State, m: Pairing = s.attack!): Comparison {
  // An on-hit cost can remove or replace the attacker before damage checks.
  const settled = s.battles?.at(-1);
  if (
    s.phase === "damage" &&
    settled &&
    settled.turn === s.turn &&
    settled.outcome === "Hit"
  )
    return settled;
  const active = s.active,
    enemy = active === 0 ? 1 : 0,
    front = s.players[active].field[m.from]!,
    target = s.players[enemy].field[m.to]!;
  const attack = attackLines(s, m.from, m.boost, m.to);
  const defend = [...unitLines(s, enemy, m.to), ...shieldLines(s)];
  if (
    !s.attack &&
    s.players[enemy].approvedSet &&
    m.to === 1 &&
    target.key === 6034 &&
    !m.boost
  ) {
    defend.push({
      source: "Striken · unboosted attack",
      unitId: target.id,
      amount: 5,
      duration: battle,
    });
  }
  return {
    attacker: info(front).name,
    target: info(target).name,
    critical: unitCritical(s, active, m.from, true),
    blocked: !!s.attack?.blocked,
    shield: s.attack?.shield ?? 0,
    attackLines: attack,
    defenseLines: defend,
    attack: sum(attack),
    defense: sum(defend),
  };
}
// Rest can change continuous effects on either side before the guard window.
export function previewBattle(s: State, m: Strike) {
  const p = s.players[s.active];
  const field = p.field.map((c, i) =>
    c && (i === m.from || (m.boost && i === m.from + 3))
      ? { ...c, rest: true }
      : c,
  );
  const players: [typeof p, typeof p] = [...s.players];
  players[s.active] = { ...p, field };
  return compareBattle({ ...s, players }, m);
}
export function outlook(s: State, c: Comparison) {
  if (c.blocked) return "Perfect guard";
  const gap = c.defense - c.attack;
  if (gap <= 0) return gap === 0 ? "Tie · hits" : "Hits now";
  const a = s.attack!;
  const possible =
    a.drive - (s.check && (s.secondary || !info(s.check).trigger) ? 1 : 0);
  const need = Math.ceil(gap / rules.trigger);
  if (possible <= 0) return "Blocked";
  return need > possible
    ? "No pass · " + need + " needed"
    : need + " × +" + rules.trigger + "K to hit";
}
