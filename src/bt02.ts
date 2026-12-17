import { lookBonus } from "./review-effects";
import { recordReveal } from "./reveals";
import { observeStand, bounce } from "./expansions";
import { canFlip, event, retire, type Effect, type Mode } from "./bt01";
import { grant } from "./battle";
import { info, isOrder, type Card } from "./cards";
import {
  place,
  ride,
  shuffle,
  type Move,
  type Player,
  type Seat,
  type State,
} from "./game";
import { allies, faceUp, payments } from "./abilities";

const same = (a: Card, b: Card) => info(a).nation === info(b).nation;
const matches = (p: Player, c: Card) => same(p.field[1]!, c);
const field = (p: Player) => allies.filter((i) => p.field[i]);
const own = (p: Player, c: Card) =>
  field(p).filter((i) => same(c, p.field[i]!));
const named = (p: Player, key: number) =>
  field(p).some((i) => p.field[i]!.key === key);
const reviveTargets = (p: Player, c: Card) =>
  own(p, c).filter((i) => c.key !== 2013 || info(p.field[i]!).grade >= 1);
const origin = (c: Card) => ({ key: c.key, id: c.id });
const effect = (
  seat: Seat,
  c: Card,
  mode: Mode,
  n = 1,
  optional = false,
): Effect => ({ ...event(seat, c.key, mode, n, optional), source: origin(c) });
const matchingUnits = (p: Player, c: Card) =>
  p.field.flatMap((u, i) => (u && same(u, c) ? [i] : []));

// Actions pay Flip from the existing damage draft. Other costs are explicit
// selections so a player can choose between copies on the field or in Soul.
export function mainSkills(p: Player, q: Player, moves: Move[]) {
  const grade = info(p.field[1]!).grade,
    up = faceUp(p);
  function add(slot: number, cost = 0, target = -1) {
    for (const payment of payments(up, cost))
      moves.push({ kind: "skill", effect: "activate", slot, target, payment });
  }
  p.drop.forEach((c, i) => {
    if (c.key === 2002 && grade >= 2 && named(p, 2050) && named(p, 2052))
      add(-2, 0, i);
    if (
      [2013, 2050].includes(c.key) &&
      matches(p, c) &&
      reviveTargets(p, c).length
    )
      add(-2, 1, i);
  });
  p.hand.forEach((c, i) => {
    if (c.key === 2069 && grade === 2 && own(p, c).length >= 2) add(-1, 0, i);
  });
  p.field.forEach((c, i) => {
    if (
      !c ||
      !info(c).previousSkills.some(
        (a) =>
          a.timing === "ACT" &&
          a.effect === "activate" &&
          (a.zone === "Field" || a.zone === (i === 1 ? "Persona" : "Ally")),
      )
    )
      return;
    switch (c.key) {
      case 2005:
        if (p.soul.length >= 5 && field(q).length) add(i);
        break;
      case 2011:
        if (p.soul.length >= 8) add(i, 5);
        break;
      case 2024:
      case 2057:
      case 2061:
        add(i, 1);
        break;
      case 2030:
      case 2032:
      case 2064:
        if (matches(p, c)) add(i, 1);
        break;
      case 2031:
        if (named(p, 2061) && named(p, 2064)) add(i, 1);
        break;
      case 2039:
        if (own(p, c).length) add(i, 2);
        break;
      case 2048:
      case 2055:
      case 2068:
      case 2074:
        if (matches(p, c)) add(i);
        break;
      case 2059:
        add(i);
        break;
      case 2080:
        if (!c.rest) add(i);
        break;
    }
  });
}
function intoSoul(p: Player, slot: number) {
  const u = p.field[slot]!;
  p.soul.push(origin(u));
  p.drop.push(...(u.under ?? []));
  p.field[slot] = null;
}
export function activate(s: State, p: Player, c: Card, slot: number) {
  const next = (mode: Mode, n = 1, optional = false) =>
    s.steps.unshift(effect(s.active, c, mode, n, optional));
  switch (c.key) {
    case 2002:
    case 2031:
      next("material02", 2);
      break;
    case 2005:
      next("vent", 5);
      break;
    case 2011:
      next("vent", 8);
      break;
    case 2013:
    case 2050:
      next("sacrifice");
      break;
    case 2024:
      retire(s, p, slot);
      next("search02", 1, true);
      break;
    case 2030:
      intoSoul(p, slot);
      next("search02", 1, true);
      break;
    case 2032:
    case 2064:
      intoSoul(p, slot);
      next("enemy", 1, true);
      break;
    case 2039:
      next("grant");
      break;
    case 2048:
    case 2074:
      intoSoul(p, slot);
      next("counter", 1, true);
      break;
    case 2055:
    case 2068:
      intoSoul(p, slot);
      next("draw");
      break;
    case 2057:
    case 2061:
      grant(p.field[slot]!, 1, c, "Flip 1");
      break;
    case 2059:
      intoSoul(p, slot);
      next("grant", 1, true);
      break;
    case 2069:
      next("sacrifice", 2);
      break;
    case 2080:
      p.field[slot]!.rest = true;
      next("grant");
      break;
  }
}
export function placement02(s: State, slot: number): Effect | undefined {
  const seat = s.active,
    p = s.players[seat],
    c = p.field[slot]!;
  const flip = () =>
    canFlip(p, 2) ? effect(seat, c, "flip", 2, true) : undefined;
  switch (c.key) {
    case 2004:
      if (slot === 1 && p.soul.length >= 5)
        return effect(seat, c, "vent", 5, true);
      break;
    case 2007:
      if (slot === 1 && p.soul.length <= 1) return flip();
      break;
    case 2012:
      if (matches(p, c)) return flip();
      break;
    case 2025:
    case 2033:
    case 2037:
      if (slot !== 1 && matches(p, c) && p.soul.length >= 2)
        return effect(seat, c, "vent", 2, true);
      break;
    case 2027:
    case 2042:
      return effect(seat, c, "revealTop");
    case 2029:
    case 2076:
      return flip();
    case 2070:
      if (field(p).length) return effect(seat, c, "sacrifice");
      break;
    case 2075:
      if (slot !== 1 && matchingUnits(p, c).some((i) => i !== slot))
        return effect(seat, c, "grant");
      break;
  }
}
// Two summoners called together must not reserve the same top card.
export function revealTop(s: State) {
  while (true) {
    const e = s.steps[0];
    if (e?.kind !== "effect" || e.mode !== "revealTop") return;
    s.steps.shift();
    const p = s.players[e.seat],
      c = e.source!,
      top = p.deck.at(-1);
    if (!top) continue;
    recordReveal(s, e.seat, c.key, top.key);
    s.log.push(info(c).name + " revealed " + info(top).name + ".");
    if (
      !isOrder(top) &&
      same(c, top) &&
      (c.key === 2027 || [1, 2].includes(info(top).grade))
    ) {
      s.steps.unshift({ ...e, mode: "circle", copy: top.id });
      return;
    }
    s.seed = shuffle(p.deck, s.seed);
  }
}
export function retired02(s: State, p: Player, c: Card) {
  const seat = p === s.players[0] ? 0 : 1;
  if (seat !== s.active && s.phase === "main") {
    for (const u of s.players[s.active].field)
      if (u && [2005, 2016].includes(u.key))
        grant(u, 3, u, "Retired " + info(c).name);
  }
  if ([2034, 2035].includes(c.key) && matches(p, c) && canFlip(p, 1))
    s.steps.push(effect(seat, c, "flip", 1, true));
}
export function soulGrowth(s: State, before: State) {
  if (s.phase !== "main" || before.active !== s.active) return;
  const p = s.players[s.active],
    old = before.players[s.active];
  // A normal ride can enter Main in the same move. Its former Persona
  // entered Soul during Ride. Only the subsequent Essence counts here.
  const count = p.soul.filter(
    (c) =>
      !old.soul.some((x) => x.id === c.id) &&
      (before.phase === "main" || old.deck.at(-1)?.id === c.id),
  ).length;
  if (!count) return;
  for (const i of allies) {
    const u = p.field[i];
    if (
      u &&
      [2015, 2028, 3012].includes(u.key) &&
      matches(p, u) &&
      old.field.some((v) => v?.id === u.id)
    )
      grant(u, count * 3, u, "Added " + count + " to Soul");
  }
}
export function attacking02(s: State) {
  const seat = s.active,
    a = s.attack!,
    p = s.players[seat],
    u = p.field[a.from]!,
    b = a.boost ? p.field[a.from + 3] : null;
  if (matches(p, u)) {
    if (u.key === 2003 && p.deck.length >= 2)
      s.steps.push(effect(seat, u, "mill02", 1, true));
    if ([2043, 2066].includes(u.key) && p.soul.length)
      s.steps.push(effect(seat, u, "vent", 1, true));
  }
  if (!b || a.from !== 1) return;
  if (u.key === 2070 && same(u, b)) grant(u, 2, u, "Boosted");
  if (b.key === 2051 && same(u, b) && p.deck.length >= 2)
    s.steps.push(effect(seat, b, "mill02", 1, true));
  if (b.key === 2023 && canFlip(p, 2) && p.hand.some((c) => same(c, b)))
    s.steps.push(effect(seat, b, "flip", 2, true));
}
export function hit02(s: State) {
  const seat = s.active,
    p = s.players[seat],
    a = s.attack!,
    c = p.field[a.from]!,
    b = a.boost ? p.field[a.from + 3] : null;
  if (b && [2044, 2072].includes(b.key) && same(c, b)) b.rest = false;
  const pay = (mode: "flip" | "vent", n: number) => {
    if (mode === "flip" ? canFlip(p, n) : p.soul.length >= n)
      s.steps.push({
        ...effect(seat, c, mode, n, true),
        persona: a.from === 1,
      });
  };
  switch (c.key) {
    case 2001:
      if (a.from !== 1) s.steps.push(effect(seat, c, "dive", 1, true));
      break;
    case 2008:
      if (a.to === 1) pay("flip", 2);
      break;
    case 2018:
      if (matches(p, c)) pay("flip", 2);
      break;
    case 2020:
      pay("vent", 2);
      break;
    case 2021:
      if (p.soul.length >= 8) pay("flip", 5);
      break;
    case 2038:
      if (matches(p, c)) pay("vent", 3);
      break;
  }
}
export function drive02(s: State) {
  const p = s.players[s.active],
    c = p.field[1]!,
    check = s.check!;
  if (
    s.phase === "drive" &&
    c.key === 2009 &&
    info(check).grade === 3 &&
    same(c, check) &&
    !isOrder(check) &&
    allies.some((i) => !p.field[i])
  )
    s.steps.push({ ...effect(s.active, c, "circle", 1, true), copy: check.id });
}
const highBeasts = [3, 44, 46, 57, 58, 64, 2030, 2033, 2040, 2059, 2068, 2079];
function eligible(c: Card, key: number) {
  if (isOrder(c) || !same(c, { key, id: "" })) return false;
  switch (key) {
    case 2024:
      return info(c).grade <= 1;
    case 2029:
      return highBeasts.includes(c.key);
    case 2030:
      return c.key === 2004;
    case 2031:
      return c.key === 2005;
    default:
      return true;
  }
}
function candidates(p: Player, e: Effect) {
  return (e.mode === "drop02" ? p.drop : p.deck)
    .filter(
      (c) =>
        !isOrder(c) &&
        !e.plan?.some((x) => x.id === c.id) &&
        (e.key === 2012 || eligible(c, e.key)) &&
        (!e.pool || e.pool.includes(c.id)),
    )
    .sort((a, b) => a.key - b.key || a.id.localeCompare(b.id));
}
export function effectChoices02(s: State, e: Effect): number[] {
  const p = s.players[e.seat],
    q = s.players[1 - e.seat],
    c = e.source!,
    key = e.key;
  switch (e.mode) {
    case "stand":
      return own(p, c).filter((i) => e.persona || info(p.field[i]!).grade <= 1);
    case "draw":
    case "look":
      return Array.from(
        { length: 1 + Math.min(p.deck.length, e.remaining) },
        (_, i) => i,
      );
    case "mill02":
      return p.deck.length >= 2 ? [1] : [];
    case "dive":
      return field(p).filter((i) => p.field[i]!.id === c.id);
    case "bounce":
      return own(p, c);
    case "grant":
      return matchingUnits(p, c).filter(
        (i) =>
          (i !== 1 || key === 2075 || key === 2059) &&
          !e.used?.includes(i) &&
          (key !== 2075 || p.field[i]!.id !== c.id),
      );
    case "enemy":
      return field(q).filter(
        (i) =>
          key === 2005 || info(q.field[i]!).grade === (key === 2032 ? 1 : 0),
      );
    case "material02":
      return field(p).filter(
        (i) =>
          p.field[i]!.key ===
          (key === 2002
            ? e.remaining === 2
              ? 2050
              : 2052
            : e.remaining === 2
              ? 2061
              : 2064),
      );
    case "sacrifice":
      return key === 2070 ? field(p) : reviveTargets(p, c);
    case "handSoul":
    case "handCall":
      return p.hand.flatMap((u, i) =>
        same(c, u) && (e.mode === "handSoul" || !isOrder(u)) ? [i] : [],
      );
    case "circle":
      return allies.filter(
        (i) =>
          !e.plan?.some((x) => x.slot === i) &&
          (![2009, 2023].includes(key) || !p.field[i]),
      );
    case "search02":
    case "drop02":
      return [...new Set(candidates(p, e).map((x) => x.key))];
    default:
      return [];
  }
}
export function galleryCopies(s: State, e: Effect, key: number) {
  return candidates(s.players[e.seat], e).filter((c) => c.key === key);
}
function finishCalls(s: State, p: Player, e: Effect) {
  const deck = e.key === 2021,
    zone = deck ? p.deck : p.drop;
  const calls = (e.plan ?? []).map(({ id, slot }) => ({
    card: take(zone, id),
    slot,
  }));
  if (deck) s.seed = shuffle(p.deck, s.seed);
  for (const { card, slot } of calls) place(s, p, card, slot);
}
function take(list: Card[], id: string) {
  const index = list.findIndex((c) => c.id === id);
  if (index < 0) throw Error("Skill source is no longer in its zone");
  return list.splice(index, 1)[0];
}
export function resolve02(s: State, e: Effect, i?: number, copy?: string) {
  const { seat, key, mode, remaining } = e,
    p = s.players[seat],
    q = s.players[1 - seat],
    c = e.source!;
  const next = (
    mode: Mode,
    n = 1,
    optional = false,
    extra: Partial<Effect> = {},
  ) => s.steps.unshift({ ...e, mode, optional, remaining: n, ...extra });
  const log = (text: string) => s.log.push(info(c).name + " · " + text);
  const draw = (n: number) => {
    const count = Math.min(n, p.deck.length);
    for (let j = 0; j < count; j++) p.hand.push(p.deck.pop()!);
    log("Draw " + count + ".");
  };
  const shuffleDeck = () => {
    s.seed = shuffle(p.deck, s.seed);
  };
  if (i === undefined) {
    if (mode === "search02" || mode === "drop02") {
      if (key === 2021 || key === 2011) finishCalls(s, p, e);
      else if (mode === "search02") shuffleDeck();
    }
    return;
  }
  if (mode === "flip" || mode === "vent") {
    if (mode === "flip") p.damage[i].up = false;
    else p.drop.push(...p.soul.splice(i, 1));
    log(mode === "flip" ? "Flip 1." : "Vent 1.");
    if (remaining > 1) return next(mode, remaining - 1);
    switch (key) {
      case 2004:
        return next("grant", 3, true);
      case 2005:
        return next("enemy");
      case 2007:
        return next("draw", 2);
      case 2008:
        return next("stand");
      case 2011:
        return next("drop02", 5, true);
      case 2012:
        return next("drop02");
      case 2018:
      case 2025:
      case 2033:
      case 2037:
      case 2038:
        return draw(1);
      case 2020:
        return next("bounce");
      case 2021:
        return mode === "flip" ? next("vent", 8) : next("look", 5);
      case 2023:
        return next("handSoul");
      case 2029:
        return next("search02", 1, true);
      case 2034:
      case 2035:
        if (p.drop.some((x) => x.id === c.id)) p.hand.push(take(p.drop, c.id));
        return;
      case 2043:
      case 2066:
        s.attack!.attackBonus = (s.attack!.attackBonus ?? 0) + 3;
        return;
      case 2076:
        return next("freeze");
    }
    throw Error("Unmapped payment " + key);
  }
  switch (mode) {
    case "draw":
      return draw(i);
    case "look":
      if (i) lookBonus(p);
      return next("search02", i, true, {
        pool: p.deck.slice(p.deck.length - i).map((x) => x.id),
      });
    case "counter":
      p.damage[i].up = true;
      log("Counter Flip 1.");
      break;
    case "freeze":
      q.field[i]!.frozen = true;
      log("Froze " + info(q.field[i]!).name + ".");
      break;
    case "stand":
      observeStand(p, i);
      log("Stand " + info(p.field[i]!).name + ".");
      break;
    case "mill02":
      p.drop.push(p.deck.pop()!, p.deck.pop()!);
      if (key === 2051) s.attack!.shadeBoost = true;
      else s.attack!.attackBonus = (s.attack!.attackBonus ?? 0) + 2;
      log("Two cards sent to Drop.");
      break;
    case "grant": {
      const u = p.field[i]!,
        amount = key === 2004 ? 5 : key === 2075 ? 2 : key === 2059 ? 3 : 4;
      grant(u, amount, c, "Skill");
      log(info(u).name + " gains +" + amount + "K.");
      if (key === 2039 || key === 2080) u.retireAtEnd = true;
      if (remaining > 1)
        next("grant", remaining - 1, true, { used: [...(e.used ?? []), i] });
      break;
    }
    case "enemy":
      log("Retired " + retire(s, q, i) + ".");
      break;
    case "bounce": {
      const u = p.field[i]!;
      bounce(s, e.seat, i);
      log("Returned " + info(u).name + " to hand.");
      break;
    }
    case "dive":
      intoSoul(p, i);
      next("handCall", 1, true);
      break;
    case "handSoul":
      p.soul.push(...p.hand.splice(i, 1));
      next("search02", 1, true);
      break;
    case "handCall":
      next("circle", 1, false, { copy: p.hand[i].id });
      break;
    case "material02":
      intoSoul(p, i);
      if (remaining > 1) next(mode, remaining - 1);
      else if (key === 2002) ride(s, p, take(p.drop, c.id));
      else next("search02", 1, true);
      break;
    case "sacrifice":
      log("Retired " + retire(s, p, i) + ".");
      if (remaining > 1) next(mode, remaining - 1);
      else if (key === 2069) ride(s, p, take(p.hand, c.id), true);
      else if (key !== 2070) next("circle", 1, false, { copy: c.id });
      break;
    case "drop02":
    case "search02": {
      const selected = galleryCopies(s, e, i).find(
        (x) => !copy || x.id === copy,
      )!;
      if ([2024, 2026, 2030, 2031].includes(key)) {
        const found = take(p.deck, selected.id);
        shuffleDeck();
        if (key === 2031) ride(s, p, found);
        else {
          (key === 2026 ? p.drop : p.hand).push(found);
          log(
            "Revealed " +
              info(found).name +
              (key === 2026 ? " to Drop." : " to hand."),
          );
        }
      } else next("circle", remaining, false, { copy: selected.id });
      break;
    }
    case "circle": {
      if (key === 2011 || key === 2021) {
        const plan = [...(e.plan ?? []), { slot: i, id: e.copy! }];
        if (remaining > 1)
          next(key === 2021 ? "search02" : "drop02", remaining - 1, true, {
            plan,
            copy: undefined,
          });
        else finishCalls(s, p, { ...e, plan });
      } else if (key === 2009) {
        s.attack!.driveCall = i;
      } else {
        const zone = [2012, 2013, 2050].includes(key)
          ? p.drop
          : key === 2001
            ? p.hand
            : p.deck;
        const unit = take(zone, e.copy!);
        if ([2023, 2029].includes(key)) shuffleDeck();
        place(s, p, unit, i);
      }
      break;
    }
  }
}
