import { compareBattle, interceptShield } from "./battle";
import { bossPlan, type AIProfile } from "./ai-plans";
import { personality } from "./ai-personality";
export { aiProfiles, bossPlan, type AIProfile, type BossPlan } from "./ai-plans";
import { info, type Card } from "./cards";
import { extraCritical, named, occupied } from "./expansion-power";
import {
  actor,
  legal,
  other,
  offense,
  power,
  defense,
  type State,
  type Move,
  type Player,
} from "./game";
// Only expose legal moves and scores. Opponent hand and draw order are never inspected.
export function decision(s: State) {
  const id = actor(s),
    p = s.players[id],
    rival = other(id),
    q = s.players[rival],
    a = s.attack;
  const hand = (cid: string) => info(p.hand.find((c) => c.id === cid)!);
  const ally = (key: number) =>
    p.field.some((c, i) => i !== 1 && c?.key === key);
  const available = (key: number) =>
    ally(key) || p.hand.some((c) => c.key === key);
  const piece = (key: number) => {
    if (ally(key) || !p.damage.some((d) => d.up)) return false;
    if (p.field[1]?.key === 14)
      return (key === 48 || key === 24) && available(48) && available(24);
    return (
      info(p.field[1]!).grade === 1 &&
      ally(3) &&
      (key === 12 || key === 46) &&
      available(12) &&
      available(46)
    );
  };
  const loss = (cid: string) => {
    const c = hand(cid);
    return (
      c.guard +
      (c.sentinel ? 22 : 0) +
      (piece(c.key) ? 24 : 0) +
      (c.personaRide ? 12 : 0)
    );
  };
  function column(front: number, back: number) {
    const u = p.field[front],
      rear = p.field[back];
    if (!u || u.rest) return 0;
    const boost =
      rear && !rear.rest && info(rear).grade <= 1 ? power(s, id, back) : 0;
    const total = power(s, id, front) + boost;
    return (
      total +
      (info(u).grade === 2 ? 2 : 0) +
      (total >= power(s, rival, 1) ? 5 : 0)
    );
  }
  const moves = legal(s);
  function score(m: Move) {
    switch (m.kind) {
      case "stride":
        return (
          65 -
          4 * m.discard.length -
          m.discard.reduce((n, id) => n + loss(id), 0)
        );
      case "gGuard":
        return a && !a.blocked && offense(s, a.from, a.boost) >= defense(s)
          ? 43
          : -1;
      case "blitz":
        return a && !a.blocked && offense(s, a.from, a.boost) >= defense(s)
          ? 31
          : -1;
      case "dress":
      case "divine":
        return 50;
      case "legion":
      case "order":
      case "generation":
        return 30;
      case "limit":
        return 8;
      case "first":
        return m.seat === id ? 1 : 0;
      case "skip":
        return 0;
      case "pick": {
        const step = s.steps[0],
          i = m.value;
        if (step.kind === "effect") {
          switch (step.mode) {
            case "search02":
            case "drop02":
              return info({ key: i }).power + 1;
            case "circle":
              return !p.field[i] ? 30 : 20 - power(s, id, i);
            case "enemy":
              return power(s, rival, i) + 1;
            case "sacrifice":
            case "bounce":
              return 30 - power(s, id, i);
            case "grant":
              return i < 3 && !p.field[i]!.rest ? 20 : 5;
            case "mill02":
              return p.deck.length > 4 ? 5 : -1;
            case "handCall":
              return info(p.hand[i]).power;
            case "handSoul":
              return 30 - loss(p.hand[i].id);
            case "look":
              return i + 1;
            case "draw":
              return i < p.deck.length ? i + 1 : -1;
            case "peek":
              return i === (info(p.deck.at(-1)!).trigger ? 0 : 1) ? 3 : 1;
            case "stand":
              return p.field[i]?.rest ? 10 : 1;
            case "freeze":
              return q.field[i]?.rest ? 15 : 1;
            case "retire":
              return 20 - power(s, id, i);
            case "discard":
            case "return":
              return 30 - loss(p.hand[i].id);
            case "essence":
              return p.deck.length > 1 ? 1 : -1;
            default:
              return 1;
          }
        }
        if (step.kind === "priority")
          return step.options[i].kind === "starter" ? 10 : 1;
        if (step.kind === "inspire") return i < 3 ? 10 : 5;
        if (step.kind === "starter")
          return p.field[i] ? -1 : i === 4 ? 20 : i >= 3 ? 12 : 3;
        if (step.kind === "vortex") return 1 + power(s, rival, i);
        if (step.kind === "find") {
          const c = info({ key: i });
          if (step.search === "search") return c.sentinel ? 30 : c.power;
          if (
            step.search === "scout" &&
            i === 46 &&
            available(12) &&
            !available(46)
          )
            return 30;
          return (
            c.power +
            (i === 2 && p.damage.filter((d) => d.up).length >= 2 ? 10 : 0)
          );
        }
        if (step.kind === "call") {
          const c = info({ key: step.key });
          return (
            (p.field[i] ? -35 : 20) +
            (c.grade >= 2 === i < 3 ? 6 : 0) -
            power(s, id, i)
          );
        }
        return 1;
      }
      case "drawTrigger":
        return 100;
      case "ride":
        return 90 - loss(m.id);
      case "handRide": {
        const c = hand(m.id),
          current = info(p.field[1]!);
        if (c.grade === current.grade) {
          if (
            c.personaRide &&
            current.personaRide &&
            current.name === c.name &&
            p.deck.length > 2
          )
            return 65;
          if (current.mechanic === "partner" && c.grade === 3) return 45;
          if (
            current.mechanic === "leader" &&
            c.mechanic === "partner" &&
            p.damage.length >= 4
          )
            return 15;
          return -1;
        }
        if (p.ride.some((r) => r.key === c.key)) return 92;
        return c.sentinel ? 1 : 42 + c.power;
      }
      case "deploy": {
        if (p.field[m.slot]) return -1;
        const c = hand(m.id);
        if (piece(c.key)) return 58;
        if (c.grade === 0 || c.sentinel) return -1;
        if (m.slot >= 3 && c.grade > 1) return -1;
        return (
          (m.slot < 3 ? 28 : 18) +
          c.power +
          (m.slot < 3 && c.grade === 1 ? -13 : 0) +
          (m.slot >= 3 && p.field[m.slot - 3] ? 3 : 0)
        );
      }
      case "swap": {
        if (s.turn === 1) return -1;
        const diff = column(m.slot + 3, m.slot) - column(m.slot, m.slot + 3);
        return diff > 0 ? Math.min(16, diff) : -1;
      }
      case "skill": {
        switch (m.effect) {
          case "approved":return 15;
          case "activate": {
            const key = (
              m.slot === -1
                ? p.hand[m.target]
                : m.slot === -2
                  ? p.drop[m.target]
                  : p.field[m.slot]!
            ).key;
            if ([2057, 2061].includes(key))
              return s.turn > 1 && !p.field[m.slot]!.rest ? 6 : -1;
            if ([2048, 2074].includes(key) && !p.damage.some((d) => !d.up))
              return -1;
            if (
              [2032, 2064].includes(key) &&
              !q.field.some(
                (c, i) =>
                  i !== 1 && c && info(c).grade === (key === 2032 ? 1 : 0),
              )
            )
              return -1;
            if ([2055, 2068].includes(key) && p.deck.length <= 2) return -1;
            return [2002, 2031, 2069].includes(key) ? 50 : 14;
          }
          case "mill":
            return p.deck.length > 6 ? 5 : -1;
          case "revive":
            return 30;
          case "rally":
            return m.slot < 3 && s.turn > 1 ? 12 : -1;
          case "exchange":
            return p.hand.some((c) => c.key === 2) ? -1 : 18;
          case "cycle":
            return m.slot >= 3 &&
              !p.field[m.slot - 3] &&
              p.hand[m.target].key === 10
              ? 5
              : -1;
          case "retire":
            return m.target === -1 ? -1 : 44 + power(s, rival, m.target);
          case "sweep":
          case "vortex":
            return q.field.filter(Boolean).length > 1 ? 62 : -1;
          case "bladeCall":
          case "recruit":
            return p.field.every(Boolean) ? -1 : 24;
          case "scout":
            return p.field.every(Boolean)
              ? -1
              : info(p.field[1]!).grade === 1
                ? 48
                : 24;
          case "search":
            return p.damage.length > 2 ? 25 : -1;
          case "restore":
            return p.damage.some((d) => !d.up) ? 20 : -1;
          case "ascend":
            return 55;
          case "ignite":
            return m.slot < 3 && s.turn > 1 ? 42 : -1;
          default:
            return m.slot < 3 ? 20 : -1;
        }
      }
      case "strike": {
        const gap = offense(s, m.from, m.boost, m.to) - power(s, rival, m.to);
        const blaze = p.field[m.from]?.blaze;
        if (gap < 0 && m.from !== 1) return -1;
        const setupStand =
          m.from !== 1 &&
          m.to === 1 &&
          !p.field[1]?.rest &&
          !p.field[0]?.rest &&
          !p.field[2]?.rest &&
          p.hasStandTriggers;
        const excess =
          m.boost &&
          offense(s, m.from, false) >= power(s, rival, m.to) &&
          m.to !== 1;
        return (
          50 +
          (setupStand ? 19 : 0) -
          (excess ? 16 : 0) +
          gap +
          (m.from === 1 ? 7 : 0) +
          (m.to === 1 ? 12 : blaze ? 40 : 0) +
          (m.boost ? 2 : 0)
        );
      }
      case "guard":
      case "sentinel":
      case "intercept": {
        const gap = offense(s, a!.from, a!.boost) - defense(s) + 1;
        if (a!.blocked) return -1;
        const threat =
          a!.to === 1 && p.damage.length + compareBattle(s).critical >= 5;
        const need = gap + (threat && a!.drive > 0 ? 5 : 0);
        if (need <= 0 || (gap <= 0 && a!.guards.length === 0)) return -1;
        if (a!.to === 1 && !threat && p.damage.length < 2) return -1;
        if (!threat && p.hand.length <= 3 && m.kind !== "intercept") return -1;
        if (m.kind === "sentinel")
          return need > 10 || (threat && a!.drive > 0)
            ? 48 - loss(m.discard)
            : -1;
        const amount =
          "id" in m ? hand(m.id).guard : interceptShield(p, p.field[m.slot]!);
        if (!amount) return -1;
        const budget =
          p.hand.reduce((sum, c) => sum + info(c).guard, 0) +
          moves.reduce(
            (n, o) =>
              n +
              (o.kind === "intercept"
                ? interceptShield(p, p.field[o.slot]!)
                : 0),
            0,
          );
        if (Math.max(gap, 1) > budget || (gap <= 0 && need > budget)) return -1;
        return (
          (amount >= need ? 34 - amount : amount) +
          (m.kind === "intercept" ? 2 : 0)
        );
      }
      case "critical":
      case "power": {
        if (s.phase === "damage") return m.slot === 1 ? 30 : 0;
        const unit = p.field[m.slot]!;
        return (
          (m.slot === a!.from &&
          !a!.blocked &&
          offense(s, a!.from, a!.boost) + 5 * a!.drive >= defense(s)
            ? 40
            : 0) +
          (m.slot < 3 ? 12 : 0) +
          (unit.rest ? 0 : 10)
        );
      }
      case "heal":
        return p.damage[m.slot].up ? 0 : 5;
      case "stand":
        return m.slot !== 1 && p.field[m.slot]?.rest
          ? m.slot < 3
            ? 25
            : 5
          : -2;
      default:
        return 0;
    }
  }
  return moves.map((move) => ({ move, score: score(move) }));
}
export function choose(choices: ReturnType<typeof decision>) {
  return choices.reduce((best, c) => (c.score > best.score ? c : best)).move;
}
// The ride line supplies grades 1–3. Look for supporting cards and keep the
// extra copy needed for a discard skill, even before riding the first one.
const supportKeys: Partial<Record<number, number[]>> = {
  1: [44, 42, 21],
  4: [5038, 6012, 4038],
  8: [3041, 3042, 4076],
  2004: [2030, 2068, 3071],
  6: [55, 2017, 17],
  4001: [4022, 4025, 4003],
  6001: [6017, 6003, 6020, 32],
  7001: [7004, 7005, 7023],
  3006: [2068, 3071, 3038],
  5002: [2, 4024, 5003, 10],
  5005: [5005, 4, 5072, 5039],
  5004: [5004, 4001, 5067, 5037],
};
const crossrideBase: Record<number, number> = { 5004: 4001, 5005: 4 };

function redraw(p: Player, level: number, anchor: number, profile?: AIProfile): Move {
  const priority = supportKeys[anchor];
  const keepCopy = profile && bossPlan(anchor)?.keepCopy;
  const ids = p.hand
    .filter((c, i) => {
      const card = info(c);
      if (keepCopy && c.key === anchor) return false;
      if (profile === "Defensive" && card.guard >= 10) return false;
      if (!priority)
        return card.grade === 3 && (level !== 2 || !card.personaRide);
      if (card.sentinel) return false;
      if (priority.includes(c.key))
        return (
          c.key !== anchor && p.hand.slice(0, i).some((x) => x.key === c.key)
        );
      if (card.trigger) return level > 0 && card.trigger !== "Heal";
      return card.grade === 3 || (level === 3 && card.grade === 2);
    })
    .map((c) => c.id);
  return { kind: "redraw", ids };
}

function tactics(s: State, anchor: number, level: number) {
  const id = actor(s),
    p = s.players[id],
    q = s.players[other(id)];
  const persona = p.field[1]!,
    grade = info(persona).grade;
  const up = p.damage.filter((d) => d.up).length;
  const slots = occupied(p);
  const allies = slots.map((i) => p.field[i]!);
  const copies = (key: number) => p.hand.filter((c) => c.key === key).length;
  const field = (key: number) => allies.some((c) => c.key === key);
  const soul = (key: number) => p.soul.some((c) => c.key === key);
  const base = crossrideBase[anchor];
  const gather = anchor === 5002 && !(soul(2) && soul(4024));
  const missing = (key: number) =>
    gather && [2, 4024].includes(key) && !field(key);
  const needsRaizer =
    anchor === 6001 && p.soul.filter((c) => named(c, "Raizer")).length < 4;
  const saving = (c: Card) => {
    if (base && c.key === anchor)
      return copies(anchor) <= (persona.key === base ? 2 : 1);
    if (base && c.key === base && grade < 3 && copies(anchor))
      return copies(base) === 1;
    if (missing(c.key)) return copies(c.key) === 1;
    if (needsRaizer && grade < 3 && named(c, "Raizer")) return true;
    return anchor === 2004 && c.key === 2030 && p.soul.length < 5;
  };
  const budget =
    base && copies(anchor)
      ? anchor === 5004 && !p.personaSet
        ? 3
        : 2
      : gather || anchor === 4001 || anchor === 3006
        ? 2
        : anchor === 4 || anchor === 1
          ? 3
          : 0;
  const step = s.steps[0];
  function pick(i: number) {
    if (step.kind === "starter" && anchor === 6001) return -1;
    if (step.kind === "find" && step.search === "recruit") {
      const c = info({ key: i });
      const front = !p.field[0] || !p.field[2];
      return (front === (c.grade === 2) ? 25 : 0) + c.power;
    }
    if (step.kind !== "effect") return;
    const { key, mode, optional, remaining } = step;
    if (mode === "flip" && optional && key !== anchor) {
      if (up - remaining < budget && !(gather && key === 5003)) return -1;
      if (key === 5003 && !missing(2) && !missing(4024)) return -1;
    }
    if (mode === "vent") {
      if (optional && key === 2004 && !slots.length) return -1;
      if (
        optional &&
        key !== anchor &&
        ((anchor === 2004 && p.soul.length <= 5) ||
          (anchor === 7001 && p.soul.length <= 8))
      )
        return -1;
      // Spend unrelated Soul first. Keep a Crossride, Moon chain or Blaster pair live.
      const c = p.soul[i];
      const important =
        c.key === base ||
        (anchor === 5002 && [2, 4024].includes(c.key)) ||
        (anchor === 3006 && [3039, 3073, 3007].includes(c.key)) ||
        (anchor === 6001 && named(c, "Raizer"));
      return important && !p.soul.some((x) => x.id !== c.id && x.key === c.key)
        ? optional
          ? -1
          : 1
        : 20;
    }
    if (mode === "library") {
      // Only the indices offered for this specific search or top-five check are visible.
      const c = p.deck[i],
        card = info(c);
      if (step.sequence?.ops[0] === "order")
        return card.trigger === "Critical"
          ? 50
          : card.trigger
            ? 30
            : card.power;
      if (missing(c.key)) return copies(c.key) ? 40 : 75;
      if (c.key === anchor || c.key === base) return 45;
      return card.power + 1;
    }
    if (mode === "search02" && key === 2029 && i === 2030) return 40;
    if (mode === "discard" || mode === "return" || mode === "handSoul") {
      if (saving(p.hand[i]) && !step.sequence?.ops[0]?.includes("copy"))
        return -1;
      if (key === 7001 && info(p.hand[i]).grade === 3) return 45;
    }
    if (mode === "stand" && p.field[i]?.rest)
      return i < 3 ? 30 + power(s, id, i) : 5;
    if (mode === "retire") return 40 - power(s, id, i) - (i < 3 ? 15 : 0);
    if (mode === "circle" && key === 5003)
      return (p.field[i] ? 0 : 30) + (i < 3 ? 10 : 1);
  }
  function deploy(c: Card, slot: number) {
    const card = info(c),
      front = slot < 3;
    if (card.sentinel) return -1;
    if (base && c.key === anchor && saving(c)) return -1;
    if (missing(c.key)) {
      const old = p.field[slot];
      if (old && [2, 4024].includes(old.key)) return -1;
      return (old ? 10 - info(old).power : 65) + (front ? 10 : 0);
    }
    if (p.field[slot]) return -1;
    if (anchor === 6 && p.hand.length <= 4 && slots.length >= 2) return -1;
    if (anchor === 6001 && named(c, "Raizer") && needsRaizer && grade < 3)
      return front === card.grade >= 2 ? 70 : 35;
    if (
      [2004, 3006].includes(anchor) &&
      [2059, 2068].includes(c.key) &&
      p.soul.length < 6
    )
      return c.key === 2068 && p.deck.length > 4 ? 60 : -1;
    if (base && [5067, 5072].includes(c.key))
      return !copies(anchor) && up && slots.length ? 30 : -1;
    if (
      anchor === 4001 &&
      slots.length < 3 &&
      up >= 2 &&
      card.trigger === "Draw"
    )
      return 15;
    if (anchor === 7001 && slots.length < 4 && card.trigger === "Draw")
      return 10;
    if (card.grade > 1 && !front) return -1;
    if (slot === 4 && [55, 5037, 5039, 4038].includes(c.key)) return 55;
    if (anchor === 5002 && c.key === 5003 && gather && up >= 2) return 52;
    if (anchor === 2004 && c.key === 2030 && p.soul.length < 5) return 50;
    if (level >= 2 && !front && card.grade === 1 && p.field[slot - 3]) {
      const attack = power(s, id, slot - 3);
      return attack < power(s, other(id), 1) ? 34 : 24 + card.power;
    }
  }
  function skill(m: Extract<Move, { kind: "skill" }>) {
    const key = (
      m.slot < 0 ? (m.slot === -1 ? p.hand : p.drop)[m.target] : p.field[m.slot]
    )?.key;
    if (key === 5072 || key === 5067) return copies(anchor) ? -1 : 60;
    if (key !== anchor && up - m.payment.length < budget && m.payment.length)
      return -1;
    if (m.effect === "ignite")
      return m.slot < 3 && !p.field[m.slot]?.blaze && (q.field[0] || q.field[2])
        ? 55
        : -1;
    if (m.effect === "recruit" && slots.length < 5) return 50;
    if (key === 4001)
      return grade === 3 && (slots.length >= 4 || q.damage.length >= 3)
        ? 50
        : -1;
    if (key === 3006) return p.deck.length > 6 ? 50 : -1;
    if (key === 2030 && p.soul.length < 5) return 60;
    if (key === 10 && gather && !field(2) && !copies(2)) return 65;
  }
  function strike(m: Extract<Move, { kind: "strike" }>, score: number) {
    const u = p.field[m.from]!;
    if (score < 0) return score;
    if (u.blaze && m.to !== 1) return score + 70;
    if (anchor === 8 && m.from !== 1 && !persona.rest) return score + 60;
    if (gather && field(2) && field(4024)) {
      if ([2, 4024].includes(u.key)) return score + 70;
      if (m.from === 1 && m.to === 1) return score + 40;
    }
    if (m.from === 1 && persona.key === 5005 && copies(5005) && up >= 2)
      return score + (p.personaSet ? (m.to===1 ? 80 : 0) : m.to !== 1 && q.damage.length < 5 ? 80 : 36);
    if (
      m.from === 1 &&
      m.to === 1 &&
      persona.key === 5004 &&
      copies(5004) &&
      up >= (p.personaSet?2:3)
    )
      return score + 45;
    if (level === 3 && m.to === 1 && q.damage.length >= 4 && m.from !== 1)
      return score + 12;
    return score;
  }
  return (m: Move, score: number) => {
    const c = "id" in m ? p.hand.find((x) => x.id === m.id) : undefined;
    switch (m.kind) {
      case "pick":
        return pick(m.value) ?? score;
      case "ride":
        return saving(c!) ? 20 : score;
      case "handRide":
        if (
          missing(c!.key) &&
          copies(c!.key) === 1 &&
          p.ride.some((x) => x.key === c!.key)
        )
          return 10;
        if (base && grade === 2 && c!.key === base && copies(anchor) >= 2)
          return 110;
        if (base && c!.key === anchor) {
          if (
            grade === 2 &&
            copies(anchor) === 1 &&
            p.ride.some((x) => x.key === anchor)
          )
            return 10;
          if (persona.key === base) return 110;
        }
        if (
          anchor === 2004 &&
          grade === 3 &&
          c!.key === anchor &&
          p.soul.length >= 4 &&
          slots.length >= 2
        )
          return 55;
        return score;
      case "deploy":
        return deploy(c!, m.slot) ?? score;
      case "skill":
        return skill(m) ?? score;
      case "strike":
        return strike(m, score);
      case "sentinel":
        return (
          score - (saving(p.hand.find((x) => x.id === m.discard)!) ? 16 : 0)
        );
      case "intercept":
      case "guard": {
        const a = s.attack!;
        if (a.to === 1 && p.damage.length + compareBattle(s).critical >= 6)
          return score;
        if (m.kind === "guard" && saving(c!)) return -1;
        if (
          m.kind === "intercept" &&
          ((gather && [2, 4024].includes(p.field[m.slot]!.key)) ||
            (needsRaizer && named(p.field[m.slot], "Raizer")))
        )
          return -1;
        if (level === 3 && a.to === 1 && up < budget && p.damage.length < 4)
          return -1;
        return score;
      }
      default:
        return score;
    }
  };
}

export function policy(s: State, level: number, anchor = 0, profile?: AIProfile): Move {
  const side = actor(s),
    me = s.players[side],
    rival = other(side),
    enemy = s.players[rival];
  if (s.phase === "redraw") return redraw(me, level, anchor, profile);
  const options = decision(s);
  if (!options.length) throw Error("No legal action for this position.");
  const plan = supportKeys[anchor] ? tactics(s, anchor, level) : undefined;
  const adjust = profile && personality(s, anchor, profile);
  const threat =
    s.phase === "guard" &&
    s.attack &&
    s.attack.to === 1 &&
    me.damage.length + compareBattle(s).critical >= 6;
  for (const option of options) {
    const m = option.move;
    if (s.steps[0]?.kind === "effect" || level === 1) continue;
    if (level === 0) {
      if (
        plan &&
        m.kind !== "pass" &&
        m.kind !== "guard" &&
        m.kind !== "intercept" &&
        m.kind !== "sentinel"
      )
        continue;
      if (m.kind === "skill" || m.kind === "swap") option.score = -5;
      if (m.kind === "strike")
        option.score =
          (m.to === 1 ? 12 : 0) + (m.boost ? 3 : 0) + (m.from === 1 ? 1 : 0);
      if (
        s.phase === "guard" &&
        !threat &&
        me.damage.length < 3 &&
        m.kind !== "pass"
      )
        option.score = -3;
      if (
        m.kind === "pass" &&
        threat &&
        !s.attack?.blocked &&
        offense(s, s.attack!.from, s.attack!.boost) >= defense(s)
      )
        option.score = -2;
    } else {
      if (
        m.kind === "strike" &&
        m.to === 1 &&
        offense(s, m.from, m.boost, m.to) >= power(s, rival, 1)
      ) {
        const lethal =
          enemy.damage.length +
            me.field[m.from]!.critical +
            extraCritical(me, m.from) >=
          6;
        option.score += (lethal ? 35 : 4) + (enemy.hand.length < 3 ? 6 : 0);
      }
      if (m.kind === "skill" && m.effect === "retire" && m.target >= 0) {
        const col = m.target % 3;
        if (enemy.field[col] && enemy.field[col + 3]) option.score += 12;
      }
      if (
        m.kind === "deploy" &&
        me.hand.length <= 3 &&
        me.damage.length >= 4 &&
        "id" in m &&
        info(me.hand.find((c) => c.id === m.id)!).guard >= 10
      )
        option.score = -1;
      if (
        m.kind === "stride" &&
        me.g.some((g) => !g.up && info(g).mechanic === "stride")
      )
        option.score += 24;
      if (
        m.kind === "sentinel" &&
        threat &&
        !s.attack!.blocked &&
        offense(s, s.attack!.from, s.attack!.boost) >= defense(s)
      )
        option.score += 35;
    }
  }
  return choose(options.map(({ move, score }) => {
    const planned = plan ? plan(move, score) : score;
    return { move, score: adjust ? adjust(move, planned) : planned };
  }));
}
