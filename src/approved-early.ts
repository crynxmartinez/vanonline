import { drawEffect } from "./effect-draw";
import { skillUsageKey, skillsFor } from "./cards";
import { dinosaur, protectedAlly } from "./approved-passive";
import { alephDraw, discardOrBottom } from "./support-early";
// BT01 028 onward and BT02. Pending choices are ordinary serializable engine
// effects. A continuation records physical cards, never their previous slots.
import { info, isOrder, type Card } from "./cards";
import {
  place,
  ride,
  other,
  shuffle,
  type State,
  type Seat,
  type Move,
  type Player,
  type SkillMove,
  type Unit,
} from "./game";
import { pendingRescue, retire, type Effect, type Mode } from "./bt01";
import { grant } from "./battle";
import { recordReveal } from "./reveals";
import { approvedHook } from "./approved";

const ally = [0, 2, 3, 4, 5];
const occupied = (p: Player) => ally.filter((i) => p.field[i]);
const open = (p: Player) => ally.filter((i) => !p.field[i]);
const field = (p: Player) => [0, 1, 2, 3, 4, 5].filter((i) => p.field[i]);
const flips = (p: Player) => p.damage.filter((c) => c.up).length;
const fresh = (c: Card): Card => ({ id: c.id, key: c.key });
const current = (p: Player, c: Card) => p.field.find((u) => u?.id === c.id);
const normal = (c: Card) => !isOrder(c) && !info(c).trigger;
const targetable = (q: Player) =>
  occupied(q).filter((i) => !q.personaSet || !protectedAlly(q, i));
const canRetire = (q: Player, i: number) =>
  q.field[i]!.key !== 6011 || q.hand.length < 4;
const vulnerable = (q: Player) => targetable(q).filter((i) => canRetire(q, i));
import { akaneTarget } from "./eligibility";
// Pre-eligibility replays must retain the original target whitelist.
const highBeasts = [
  3, 44, 46, 57, 58, 64, 2030, 2033, 2040, 2059, 2068, 2079, 4081, 4082, 5016,
];
const once = (c: Card, index: number, byName = false) =>
  skillUsageKey(c, info(c).skills[index], byName || undefined);
const used = (p: Player, token: string) => p.usedSkills?.includes(token);
function mark(p: Player, token?: string) {
  if (token && !used(p, token)) (p.usedSkills ??= []).push(token);
}
function first(p: Player, c: Card, index = 0, byName = false) {
  const token = once(c, index, byName);
  if (used(p, token)) return false;
  mark(p, token);
  return true;
}
function draw(p: Player, count = 1) {
  for (let i = 0; i < count && p.deck.length; i++) drawEffect(p);
}
function mill(p: Player, n: number) {
  for (let i = 0; i < n && p.deck.length; i++) p.drop.push(p.deck.pop()!);
}
function essence(s: State, seat: Seat, n = 1) {
  const p = s.players[seat];
  const count = Math.min(n, p.deck.length);
  for (let i = 0; i < n && p.deck.length; i++) {
    const card = p.deck.pop()!;
    p.soul.push(card);
    approvedHook(s, "essence", seat, -1, card);
  }
  if (p.supportSet && count >= 2)
    approvedHook(s, "soulPair", seat, count, p.soul.at(-1)!);
}
function moveAlly(s: State, seat: Seat, i: number, zone: "hand" | "soul") {
  const p = s.players[seat],
    u = p.field[i]!;
  p.field[i] = null;
  p.drop.push(...(u.under ?? []));
  p[zone].push(fresh(u));
  approvedHook(s, zone === "hand" ? "bounce" : "soul", seat, i, u);
}
function stand(s: State, seat: Seat, i: number) {
  const u = s.players[seat].field[i];
  if (!u?.rest) return;
  u.rest = false;
  approvedHook(s, "stand", seat, i, u);
}
function sacrifice(
  s: State,
  p: Player,
  slot: number,
  source: Card,
  asCost = true,
) {
  const flags = (p.approvedData ??= {});
  if (asCost) flags.retireSource = fresh(source);
  else flags.retireEffect = true;
  retire(s, p, slot);
  delete flags.retireSource;
  delete flags.retireEffect;
}
function bonus(s: State, amount: number) {
  if (s.attack && amount)
    s.attack.attackBonus = (s.attack.attackBonus ?? 0) + amount;
}
function revealed(s: State, seat: Seat, source: Card, c: Card) {
  recordReveal(s, seat, source.key, c.key);
  s.log.push(info(source).name + " · revealed " + info(c).name + ".");
}
function rode(s: State, p: Player, c: Card, n = 0) {
  ride(s, p, c);
  if (n) grant(p.field[1]!, n, c, "Superior ride");
}

type Options = {
  remaining?: number;
  optional?: boolean;
  token?: string;
  next?: string;
  slot?: number;
  target?: string;
  sourceZone?: "deck" | "drop" | "hand";
  bonus?: number;
  small?: boolean;
  picks?: number[];
  pool?: string[];
  plan?: { id: string; slot: number }[];
};
function decision(
  seat: Seat,
  c: Card,
  op: string,
  label: string,
  mode: Mode = "option",
  opts: Options = {},
): Effect {
  return {
    kind: "effect",
    seat,
    source: fresh(c),
    key: c.key,
    mode,
    remaining: opts.remaining ?? 1,
    optional: opts.optional ?? false,
    approved: { op, label, ...opts },
  };
}
function queue(s: State, e: Effect, front = false) {
  if (choices(s, e).some((m) => m.kind === "pick")) {
    if (front) s.steps.unshift(e);
    else s.steps.push(e);
  }
}
// Choose one alternative, then pay Flip and Vent separately. A declined AUTO
// does not spend its once-per-turn use. No second decline after commitment.
type Price = {
  flip: number;
  vent: number;
  outcome: string;
  value: number;
  label?: string;
  slot?: number;
};
function payment(
  s: State,
  seat: Seat,
  c: Card,
  prices: Price[],
  optional: boolean,
  token?: string,
  front = false,
) {
  const p = s.players[seat];
  if (token && used(p, token)) return;
  const payable = prices.filter(
    (v) => flips(p) >= v.flip && p.soul.length >= v.vent,
  );
  if (!payable.length) return;
  if (payable.length === 1 && !payable[0].label) {
    charge(s, seat, c, payable[0], optional, token, front);
    return;
  }
  const e = decision(seat, c, "price", "Choose a cost", "option", {
    optional,
    token,
  });
  e.approved!.prices = payable;
  queue(s, e, front);
}
function charge(
  s: State,
  seat: Seat,
  c: Card,
  price: Price,
  optional: boolean,
  token?: string,
  front = false,
) {
  const mode = price.flip ? "flip" : "vent";
  const e = decision(seat, c, "pay", mode === "flip" ? "Flip" : "Vent", mode, {
    optional,
    token,
    remaining: price.flip || price.vent,
  });
  e.approved!.price = price;
  queue(s, e, front);
}
function auto(
  s: State,
  seat: Seat,
  c: Card,
  flip: number,
  vent: number,
  outcome: string,
  token?: string,
) {
  payment(s, seat, c, [{ flip, vent, outcome, value: 1 }], true, token);
}
function actToken(c: Card, p: Player) {
  const skills = skillsFor(c, true, true, !!p.personaSet, !!p.supportSet);
  const i = skills.findIndex((a) => a.timing === "ACT");
  if (c.key === 2002 && !p.personaSet) return info(c).name + "/name.ACT.0";
  if (c.key === 36 && p.personaSet) return once(c, 1);
  if ([37, 2002, 2013, 2025, 2050].includes(c.key)) return once(c, i, true);
  if (
    [
      39, 43, 49, 61, 2004, 2005, 2006, 2011, 2021, 2039, 2046, 2055, 2061,
      2068, 2080,
    ].includes(c.key)
  )
    return once(c, i);
}
function retirementTargets(p: Player, c: Card) {
  return vulnerable(p).filter((i) => {
    const grade = info(p.field[i]!).grade;
    switch (c.key) {
      case 2006:
        return p.personaSet || grade === 2;
      case 2032:
        return grade <= 1;
      default:
        return true;
    }
  });
}
function allyTargets(p: Player, c: Card) {
  return occupied(p).filter((i) => {
    const u = p.field[i]!;
    if (u.id === c.id) return false;
    switch (c.key) {
      case 51:
        return i % 3 === p.field.findIndex((x) => x?.id === c.id) % 3;
      case 2053:
        return u.approvedData?.origin === "drop";
      case 2058:
        return info(u).grade <= 1;
      case 2073:
        return u.approvedData?.stood;
      case 2013:
        return u.key !== 2013;
      default:
        return true;
    }
  });
}
function canAct(
  p: Player,
  q: Player,
  c: Card,
  slot: number,
  up: number,
): boolean {
  const grade = info(p.field[1]!).grade,
    self = p.field[slot],
    k = c.key;
  if (slot === -1) return k === 2069 && grade === 2 && occupied(p).length >= 2;
  if (slot === -2) {
    switch (k) {
      case 37:
        return grade === 2 && (up >= 2 || (up > 0 && p.deck.length >= 3));
      case 2002:
        return (
          !p.personaSet &&
          grade >= 2 &&
          [2050, 2052].every((key) => p.field.some((x) => x?.key === key))
        );
      case 2013:
        return (
          (up > 0 ||
            !!(
              p.supportSet &&
              p.supportTurn?.personaDropCall &&
              p.soul.length >= 2
            )) &&
          allyTargets(p, c).length > 0
        );
      case 2025:
        return p.drop.some((x) => x.key === 2025 && x.id !== c.id);
      case 2050:
        return (up > 0 || p.soul.length > 0) && occupied(p).length > 0;
      case 2053:
        return allyTargets(p, c).length > 0;
      default:
        return false;
    }
  }
  if (k === 39) return up > 0 && targetable(q).length > 0;
  if (k === 43) return !self!.rest;
  if (slot === 1) {
    switch (k) {
      case 36:
        return (
          !!p.personaSet &&
          up > 0 &&
          p.soul.length >= 3 &&
          targetable(q).length > 0
        );
      case 2004:
        return p.personaSet
          ? p.soul.length >= 3
          : p.soul.length >= 5 && occupied(p).length > 0;
      case 2005:
        if (p.personaSet)
          return (
            p.soul.length >= 5 ||
            (p.soul.length >= 2 && vulnerable(q).some((i) => i >= 3))
          );
        return p.soul.length >= 2 && vulnerable(q).length > 0;
      case 2006:
        return up > 0;
      case 2011:
        return p.soul.length >= 2 && up > 0;
      case 2021:
        return p.soul.length >= (p.personaSet ? 3 : 6);
      case 2031:
        return (
          up > 0 &&
          [2061, 2064].every((key) => p.field.some((x) => x?.key === key))
        );
      default:
        return false;
    }
  }
  switch (k) {
    case 45:
    case 51:
    case 2058:
    case 2073:
      return allyTargets(p, c).length > 0;
    case 48:
    case 57:
    case 78:
    case 2046:
    case 2055:
    case 2059:
    case 2068:
      return true;
    case 49:
      return !self!.rest && p.hand.length > 0;
    case 54:
    case 2048:
    case 2067:
    case 2074:
      return p.damage.some((d) => !d.up);
    case 61:
      return !self!.rest && p.deck.length > 0 && q.deck.length > 0;
    case 2024:
    case 2030:
      return up > 0;
    case 2032:
      return (
        (up > 0 || (!!p.supportSet && waiveKimnara(q))) &&
        retirementTargets(q, c).length > 0
      );
    case 2039:
      return up > 0 && allyTargets(p, c).length > 0;
    case 2061:
      return up > 0 && p.field.some((x) => x?.key === 2031);
    case 2064:
      return (
        up > 0 &&
        (q.personaSet ? vulnerable(q) : occupied(q)).some(
          (i) => info(q.field[i]!).grade <= (p.field[1]?.key === 2031 ? 1 : 0),
        )
      );
    case 2080:
      return !self!.rest && allyTargets(p, c).length > 0;
    default:
      return false;
  }
}
const waiveKimnara = (q: Player) =>
  occupied(q).filter((i) => info(q.field[i]!).grade === 2).length >= 3;
function extraAct(p: Player, c: Card, slot: number) {
  if (
    !p.supportSet ||
    slot < 0 ||
    slot === 1 ||
    ![43, 2051, 2061, 2066].includes(c.key) ||
    used(p, once(c, 1, true))
  )
    return false;
  switch (c.key) {
    case 43:
      return occupied(p).length === 1;
    case 2051:
      return p.field[1]?.key === 2002;
    case 2061:
      return p.field[1]?.key === 2005 && occupied(p).length > 1;
    case 2066:
      return p.soul.length === 1;
  }
  return false;
}
function useExtraAct(s: State, seat: Seat, c: Card, slot: number) {
  const p = s.players[seat];
  mark(p, once(c, 1, true));
  if (c.key === 2066) {
    payment(
      s,
      seat,
      c,
      [{ flip: 0, vent: 1, outcome: "turnPower", value: 1 }],
      false,
    );
    return;
  }
  moveAlly(s, seat, slot, "soul");
  if (c.key === 43) {
    draw(p);
    queue(
      s,
      decision(seat, c, "handBottom", "Put a card on deck bottom", "return"),
      true,
    );
  } else if (c.key === 2051) {
    queue(
      s,
      decision(
        seat,
        c,
        "millChoice",
        "Send up to two cards to Drop",
        "option",
        { optional: true },
      ),
      true,
    );
  } else
    queue(
      s,
      decision(seat, c, "power", "Power +3,000 to an Ally", "grant", {
        next: "iron",
      }),
      true,
    );
}
export function mainMoves(s: State, moves: Move[]) {
  const p = s.players[s.active],
    q = s.players[other(s.active)],
    up = flips(p);
  function add(c: Card, slot: number, target = -1) {
    if (
      extraAct(p, c, slot) ||
      (canAct(p, q, c, slot, up) && !used(p, actToken(c, p) ?? ""))
    )
      moves.push({
        kind: "skill",
        effect: "approved",
        slot,
        target,
        payment: [],
      });
  }
  p.field.forEach((u, i) => {
    if (u) add(u, i);
  });
  p.drop.forEach((c, i) => add(c, -2, i));
  p.hand.forEach((c, i) => add(c, -1, i));
}
export function activate(s: State, m: SkillMove, c: Card, original = false) {
  const seat = s.active,
    p = s.players[seat],
    slot = m.slot;
  if (!original && extraAct(p, c, slot)) {
    if (
      !canAct(p, s.players[other(seat)], c, slot, flips(p)) ||
      used(p, actToken(c, p) ?? "")
    )
      return useExtraAct(s, seat, c, slot);
    queue(
      s,
      decision(seat, c, "chooseAct", "Choose an ACT", "option", { slot }),
    );
    return;
  }
  mark(p, actToken(c, p));
  const pay = (flip: number, vent: number, outcome: string) =>
    payment(s, seat, c, [{ flip, vent, outcome, value: 1 }], false);
  const prompt = (
    op: string,
    title: string,
    mode: Mode = "option",
    opts: Options = {},
  ) => queue(s, decision(seat, c, op, title, mode, opts));
  if (p.personaSet) {
    const twoVents = (
      low: number,
      first: string,
      high: number,
      second: string,
    ) =>
      payment(
        s,
        seat,
        c,
        [
          { flip: 0, vent: low, outcome: first, value: low },
          { flip: 0, vent: high, outcome: second, value: high },
        ],
        false,
      );
    switch (c.key) {
      case 2013:
        if (p.supportSet && p.supportTurn?.personaDropCall)
          return payment(
            s,
            seat,
            c,
            [
              { flip: 1, vent: 0, outcome: "granblue", value: 1 },
              { flip: 0, vent: 2, outcome: "granblue", value: 2 },
            ],
            false,
          );
        break;
      case 2032:
        if (p.supportSet && waiveKimnara(s.players[other(seat)])) {
          if (!flips(p)) return outcome(s, seat, c, "paidAct");
          return payment(
            s,
            seat,
            c,
            [
              { flip: 1, vent: 0, outcome: "paidAct", value: 1 },
              {
                flip: 0,
                vent: 0,
                outcome: "paidAct",
                value: 0,
                label: "Put this unit into Soul without Flip",
              },
            ],
            false,
          );
        }
        break;
      case 36:
        return pay(1, 3, "demon");
      case 2004:
        return twoVents(3, "saverColumn", 5, "saver");
      case 2005:
        return vulnerable(s.players[other(seat)]).some((i) => i >= 3)
          ? twoVents(2, "flareRear", 5, "flareColumn")
          : pay(0, 5, "flareColumn");
      case 2021:
        return twoVents(3, "uniteSmall", 6, "unite");
    }
  }
  switch (c.key) {
    case 37:
      payment(
        s,
        seat,
        c,
        [
          { flip: 2, vent: 0, outcome: "frank", value: 2 },
          ...(p.deck.length >= 3
            ? [
                {
                  flip: 1,
                  vent: 0,
                  outcome: "frankMill",
                  value: 1,
                  label: "Flip 1 & send top three to Drop",
                },
              ]
            : []),
        ],
        false,
      );
      break;
    case 39:
      pay(1, 0, "freeze");
      break;
    case 43:
      p.field[slot]!.rest = true;
      draw(p);
      prompt("discard", "Discard a card", "discard");
      break;
    case 49:
      p.field[slot]!.rest = true;
      prompt("gojo", "Discard a card to draw", "discard");
      break;
    case 61: {
      p.field[slot]!.rest = true;
      const x = p.deck.pop()!,
        q = s.players[other(seat)],
        y = q.deck.pop()!;
      revealed(s, seat, c, x);
      revealed(s, other(seat), c, y);
      for (const [id, top, rival] of [
        [seat, x, y],
        [other(seat), y, x],
      ] as const) {
        if (p.supportSet && id === seat && [2, 3].includes(info(top).grade)) {
          p.deck.push(top);
          prompt("shout", "Leave revealed card on top?", "option", {
            next: info(top).grade >= info(rival).grade ? "hand" : "soul",
          });
        } else if (info(top).grade >= info(rival).grade)
          s.players[id].hand.push(top);
        else {
          s.players[id].soul.push(top);
          approvedHook(s, "soul", id, -1, top);
        }
      }
      break;
    }
    case 2002:
      prompt("materials", "Put Samurai Spirit into Soul", "material02", {
        remaining: 2,
      });
      break;
    case 2004:
      pay(0, 5, "saver");
      break;
    case 2005:
      payment(
        s,
        seat,
        c,
        [
          { flip: 0, vent: 2, outcome: "flare1", value: 2 },
          ...(vulnerable(s.players[other(seat)]).length >= 2
            ? [{ flip: 0, vent: 5, outcome: "flare2", value: 5 }]
            : []),
        ],
        false,
      );
      break;
    case 2006:
      pay(1, 0, "blockade");
      break;
    case 2011:
      payment(
        s,
        seat,
        c,
        [
          { flip: 1, vent: 2, outcome: "bass1", value: 1 },
          { flip: 3, vent: 6, outcome: "bass3", value: 3 },
        ],
        false,
      );
      break;
    case 2013:
      pay(1, 0, "granblue");
      break;
    case 2021:
      pay(0, 6, "unite");
      break;
    case 2025:
      prompt("bindTwin", "Bind another Dancing Cutlass");
      break;
    case 2024:
    case 2030:
    case 2031:
    case 2032:
    case 2039:
    case 2061:
    case 2064:
      pay(1, 0, "paidAct");
      break;
    case 2050:
      payment(
        s,
        seat,
        c,
        [
          { flip: 1, vent: 0, outcome: "granblue", value: 1 },
          { flip: 0, vent: 1, outcome: "granblue", value: 2 },
        ],
        false,
      );
      break;
    case 2053:
      p.bound.push(...p.drop.splice(m.target, 1));
      prompt("power", "Choose a unit called from Drop", "grant");
      break;
    case 2069:
      prompt("dino", "Retire two Allies", "sacrifice", { remaining: 2 });
      break;
    case 2080:
      p.field[slot]!.rest = true;
      prompt("power", "Choose an Ally to retire at turn end", "grant");
      break;
    default:
      moveAlly(s, seat, slot, "soul");
      switch (c.key) {
        case 48:
          alephDraw(s, seat, c);
          break;
        case 45:
        case 51:
        case 2059:
        case 2073:
          prompt("power", "Choose a unit", "grant", { slot });
          break;
        case 54:
        case 2048:
        case 2067:
        case 2074:
          prompt("counter", "Counter Flip 1", "counter");
          break;
        case 57:
          if (p.deck.length) {
            approvedHook(
              s,
              "look",
              seat,
              slot,
              c,
              undefined,
              Math.min(p.deck.length, 2),
            );
            prompt("orderTop", "Choose the top card");
          }
          break;
        case 78:
          mill(p, 3);
          break;
        case 2058:
          prompt("stand", "Stand an Ally", "stand");
          break;
        default:
          draw(p);
      }
  }
}

function deckMatches(c: Card, k: number, special = false) {
  if (isOrder(c)) return false;
  switch (k) {
    case 34:
      return c.key === 67;
    case 2024:
      return info(c).grade <= 1;
    case 2029:
      return special
        ? c.key === 2030
        : info(c).nation === info({ key: k }).nation &&
            highBeasts.includes(c.key);
    case 2030:
      return c.key === 2004;
    case 2031:
      return c.key === 2005;
    default:
      return true;
  }
}
function ids(list: Card[], predicate: (c: Card) => boolean) {
  return list.flatMap((c, i) => (predicate(c) ? [i] : []));
}
function poolCards(p: Player, e: Effect) {
  const data = e.approved!;
  return (data.pool as string[]).flatMap((id) => {
    const card = p.deck.find((x) => x.id === id);
    return card && !data.plan?.some((x: { id: string }) => x.id === id)
      ? [card]
      : [];
  });
}
function selection(s: State, e: Effect): number[] {
  const { key: k, seat, remaining, source } = e,
    d = e.approved!,
    c = source!,
    p = s.players[seat],
    q = s.players[other(seat)];
  const own = occupied(p),
    others = own.filter((i) => p.field[i]!.id !== c.id);
  if (p.supportSet && d.token && used(p, d.token)) return [];
  switch (d.op) {
    case "chooseAct":
    case "discardOrBottom":
    case "shout":
    case "cray":
    case "pongalChoice":
      return [0, 1];
    case "dust":
      return [1, 2];
    case "alephMaterial":
      return ids(p.drop, (x) => x.key === (k === 14 ? 24 : 14));
    case "handBottom":
      return p.hand.map((_, i) => i);
    case "core":
      return ids(p.hand, (x) => info(x).grade <= 1);
    case "gojoSoul":
      return p.drop.some((x) => x.id === d.target) ? [1] : [];
    case "blueblood":
    case "optionalPeek":
      return p.deck.length ? [1] : [];
    case "move":
      return current(p, c)
        ? open(p).filter((i) => (k === 2022 ? i < 3 : i >= 3))
        : [];
    case "moveOther":
      return !p.field[d.slot] ? others : [];
    case "personaPower":
    case "nightmare":
      return [1];
    case "restOnly":
      return targetable(q).filter((i) => !q.field[i]!.rest);
    case "extraEssence":
    case "frankBoost":
      return p.deck.length ? [1] : [];
    case "millChoice":
      return Array.from(
        { length: Math.min(p.deck.length, k === 2011 || k === 2051 ? 2 : 3) },
        (_, i) => i + 1,
      );
    case "spiritSoul":
      return ids(p.soul, (x) => [2050, 2052].includes(x.key));
    case "spiritCost":
      return own.filter((i) => p.field[i]!.rest);
    case "cocoBottom":
      return p.soul.map((_, i) => i);
    case "cocoReturn":
      return p.hand.map((_, i) => i);
    case "flareColumn":
      return [0, 1, 2];
    case "flareRear":
      return vulnerable(q).filter((i) => i >= 3);
    case "dinoBoost":
      return others.filter((i) => p.field[i]!.rest);
    case "dinoTarget":
      return field(p).filter((i) => p.field[i]!.id !== c.id);
    case "price":
      return (d.prices as Price[])
        .filter((v) => flips(p) >= v.flip && p.soul.length >= v.vent)
        .map((v) => v.value);
    case "pay":
      if (d.token && used(p, d.token)) return [];
      if (e.mode === "vent")
        return p.soul.length >= remaining ? p.soul.map((_, i) => i) : [];
      if (flips(p) < remaining || p.soul.length < d.price.vent) return [];
      return p.damage.flatMap((v, i) => (v.up ? [i] : []));
    case "counter":
      return p.damage.flatMap((v, i) => (v.up ? [] : [i]));
    case "counterOnce":
      return used(p, d.token)
        ? []
        : p.damage.flatMap((v, i) => (v.up ? [] : [i]));
    case "discard":
    case "gojo":
    case "phantom":
    case "dan":
      return p.hand.map((_, i) => i);
    case "materials":
      return own.filter(
        (i) =>
          p.field[i]!.key ===
          (k === 2002
            ? remaining === 2
              ? 2050
              : 2052
            : remaining === 2
              ? 2061
              : 2064),
      );
    case "bindTwin":
      return ids(p.drop, (x) => x.key === 2025 && x.id !== c.id);
    case "dino":
    case "sacrifice":
      return allyTargets(p, c);
    case "sonic":
    case "cannon":
    case "deathrex":
      return others;
    case "grant3":
      return own.filter(
        (i) =>
          !d.picks?.includes(i) &&
          (d.next !== "column" || !d.picks?.length || i % 3 === d.picks[0] % 3),
      );
    case "power":
      switch (k) {
        case 40:
          if (p.supportSet && occupied(q).every((i) => q.field[i]!.rest))
            return field(p);
          return p.supportSet ? own : others;
        case 60:
          return own.filter((i) => !p.field[i]!.rest);
        case 51:
          return own.filter((i) => i % 3 === d.slot % 3);
        case 2028:
        case 2075:
          return field(p).filter(
            (i) => p.field[i]!.id !== c.id && !d.picks?.includes(i),
          );
        case 2059:
        case 2062:
          return field(p);
        case 2061:
          if (d.next === "iron") return own;
          return field(p).filter((i) => p.field[i]!.key === 2031);
        default:
          return allyTargets(p, c);
      }
    case "stand":
      if (k === 2008 && d.slot === 1)
        return own.filter((i) => !d.picks?.includes(i));
      if (k === 2058 || k === 2008)
        return own.filter((i) => info(p.field[i]!).grade <= 1);
      return others;
    case "orderTop":
      return p.deck.length > 1 ? [0, 1] : p.deck.length ? [0] : [];
    case "peek":
      return p.deck.length ? [0, 1] : [];
    case "enemy":
      if (k === 2064)
        return vulnerable(q).filter(
          (i) => info(q.field[i]!).grade <= (p.field[1]?.key === 2031 ? 1 : 0),
        );
      return retirementTargets(q, c);
    case "freeze":
      return targetable(q).filter((i) => k !== 79 || q.field[i]!.rest);
    case "soulEnemy":
      return targetable(q);
    case "cycloneReturn":
    case "wonder":
      return ids(p.drop, normal);
    case "drop":
      return [
        ...new Set(
          p.drop
            .filter(
              (x) =>
                !isOrder(x) &&
                (k !== 2012 || x.key !== 2012) &&
                (k !== 2002 || [2050, 2052].includes(x.key)) &&
                !(
                  p.personaSet &&
                  (k === 2002 || k === 2011) &&
                  d.plan?.some((f: { id: string }) => {
                    const chosen = p.drop.find((card) => card.id === f.id);
                    return (
                      chosen &&
                      (k === 2002
                        ? x.key === chosen.key
                        : info(x).grade === info(chosen).grade)
                    );
                  })
                ) &&
                (k !== 34 || x.key === 67) &&
                !d.plan?.some((f: { id: string }) => f.id === x.id),
            )
            .map((x) => x.key),
        ),
      ].sort((a, b) => a - b);
    case "deck":
      return [
        ...new Set(
          p.deck
            .filter(
              (x) =>
                k === 2029 && p.eligibilitySet
                ? !isOrder(x) && !info(x).gUnit && akaneTarget(info(x), d.bonus === 3, info(p.field[1]!).name.includes("Garmore"))
                : deckMatches(x, k, d.bonus === 3) ||
                (p.supportSet &&
                  k === 2029 &&
                  d.bonus === 3 &&
                  info(p.field[1]!).name.includes("Garmore") &&
                  [4081, 4082].includes(x.key)),
            )
            .map((x) => x.key),
        ),
      ].sort((a, b) => a - b);
    case "chooseZone":
      return p.drop.some((x) => x.key === 67) ? [0, 1] : [1];
    case "place":
    case "multiPlace":
      if (k === 34 && d.slot !== undefined)
        return open(p).filter((i) => i !== d.slot);
      return (k === 2021 || k === 2023 || k === 2002 ? open(p) : ally).filter(
        (i) => !d.plan?.some((f: { slot: number }) => f.slot === i),
      );
    case "callPool":
      return poolCards(p, e).flatMap((x, i) =>
        !isOrder(x) && (k !== 2042 || [1, 2].includes(info(x).grade))
          ? [i]
          : [],
      );
    case "bottom":
      return poolCards(p, e).map((_, i) => i);
    case "sky":
      return own.filter((i) => p.field[i]!.id === c.id);
    case "skyCall":
      return ids(p.hand, (x) => !isOrder(x));
    case "driveCall":
      return open(p);
    case "bounce":
      return others.filter((i) => k !== 2036 || normal(p.field[i]!));
    case "ruin":
    case "shade":
      return p.deck.length >= 2 ? [1] : [];
    case "panther":
      return [5, 10];
    default:
      throw Error("Unknown early card choice " + d.op);
  }
}
export function choices(s: State, e: Effect): Move[] {
  const values = selection(s, e);
  const moves: Move[] = values.map((value) => ({ kind: "pick", value }));
  if (e.optional || !moves.length) moves.push({ kind: "skip" });
  return moves;
}
export function label(e: Effect, i: number, p: Player): string | undefined {
  const d = e.approved!;
  switch (d.op) {
    case "chooseAct":
      return e.key === 43
        ? i
          ? "Move to Soul, draw and return one"
          : "Rest, draw and discard"
        : i
          ? "Move to Soul and power an Ally"
          : "Flip 1 for Blazing Core Dragon";
    case "dust":
      return "Essence " + i;
    case "discardOrBottom":
      return i ? "Put on deck bottom" : "Discard";
    case "shout":
      return i ? "Leave on top" : "Put into " + d.next;
    case "cray":
      return i ? "Persona Power +3,000" : "Stand and get Power +3,000";
    case "pongalChoice":
      return i ? "Essence 1" : "Search for Soul Saver Dragon";
    case "blueblood":
      return "Send top card to Drop";
    case "optionalPeek":
      return "Look at deck top";
    case "gojoSoul":
      return "Put Dragonic Overlord into Soul";
    case "personaPower":
      return "Persona Power +3,000";
    case "nightmare":
      return "Power +5,000";
    case "extraEssence":
      return "Essence 1";
    case "frankBoost":
      return "Send top card to Drop";
    case "millChoice":
      return "Send " + i + " to Drop";
    case "flareColumn":
      return ["Left column", "Center column", "Right column"][i];
    case "price": {
      const price = (d.prices as Price[]).find((v) => v.value === i);
      if (!price) return;
      return (
        price.label ??
        [
          price.flip ? "Flip " + price.flip : "",
          price.vent ? "Vent " + price.vent : "",
        ]
          .filter(Boolean)
          .join(" & ")
      );
    }
    case "orderTop":
      return info(p.deck.at(-1 - i)!).name + " on top";
    case "peek":
      return (i ? "Bottom" : "Top") + " · " + info(p.deck.at(-1)!).name;
    case "alephMaterial":
    case "cycloneReturn":
    case "bindTwin":
    case "wonder":
      return info(p.drop[i]).name + " · Drop " + (i + 1);
    case "chooseZone":
      return i ? "Search deck" : "Choose from Drop";
    case "bottom":
    case "callPool":
      return info(poolCards(p, e)[i]).name;
    case "ruin":
    case "shade":
      return "Send top two cards to Drop";
    case "panther":
      return i === 5
        ? "Power +5,000"
        : "Power +10,000 · move into Soul after battle";
    case "deck":
    case "drop":
      return info({ key: i }).name;
  }
}
function findCard(zone: Card[], id: string): Card | undefined {
  const index = zone.findIndex((c) => c.id === id);
  return index >= 0 ? zone.splice(index, 1)[0] : undefined;
}
function shuffleDeck(s: State, p: Player) {
  s.seed = shuffle(p.deck, s.seed);
}
function startTop(s: State, seat: Seat, c: Card, n: number) {
  const p = s.players[seat],
    pool = p.deck
      .slice(-n)
      .reverse()
      .map((v) => v.id);
  if (!pool.length) return;
  approvedHook(s, "look", seat, -1, c, undefined, pool.length);
  nextTop(s, seat, c, pool, [], false, c.key === 2021 && n === 3);
}
type Plan = { id: string; slot: number }[];
// Reserve all selected cards before calling. Changing the deck during a call
// must not accidentally expose a new card or replace another reserved card.
function nextTop(
  s: State,
  seat: Seat,
  c: Card,
  pool: string[],
  plan: Plan,
  done = false,
  small = false,
) {
  const p = s.players[seat],
    opts = { pool, plan, small },
    limit = c.key === 2021 && !small ? 3 : 1;
  const e = decision(
    seat,
    c,
    "callPool",
    "Choose up to " +
      (limit - plan.length) +
      " units from the top of your deck",
    "option",
    { ...opts, optional: true },
  );
  if (
    !done &&
    plan.length < (c.key === 2021 ? Math.min(open(p).length, limit) : 1) &&
    selection(s, e).length
  ) {
    s.steps.unshift(e);
    return;
  }
  const left = poolCards(p, e);
  if (left.length > 1) {
    s.steps.unshift(
      decision(
        seat,
        c,
        "bottom",
        "Choose next card for the bottom of your deck",
        "option",
        opts,
      ),
    );
    return;
  }
  if (left.length) p.deck.unshift(findCard(p.deck, left[0].id)!);
  finishPlan(s, seat, c, plan, "deck", small);
}
function finishPlan(
  s: State,
  seat: Seat,
  c: Card,
  plan: Plan,
  zone: "deck" | "drop",
  small = false,
) {
  const p = s.players[seat],
    calls = plan.map((x) => ({ ...x, card: findCard(p[zone], x.id) }));
  const placed: Unit[] = [];
  for (const { card, slot } of calls)
    if (card) {
      place(s, p, card, slot, zone);
      if (p.supportSet) {
        for (const previous of placed)
          approvedHook(s, "callPair", seat, slot, p.field[slot]!, previous);
        placed.push(p.field[slot]!);
      }
      if (c.key === 2021 && !small)
        grant(p.field[slot]!, 5, c, "Called from top five");
      if (c.key === 2002) bonus(s, 5);
      if (p.personaSet && c.key === 2011 && calls.length === 3)
        grant(p.field[slot]!, 5, c, "Three grades called");
    }
  if (p.personaSet && c.key === 2021 && calls.length === 3)
    outcome(s, seat, c, "refund");
}
function blockade(c: Card, p: Player, q: Player) {
  const unit = current(p, c);
  const count = occupied(q).filter((i) => info(q.field[i]!).grade === 2).length;
  if (!unit) return;
  if (count) grant(unit, 5 * count, c, "Opposing grade 2 Allies");
  if (count >= 3) unit.critical++;
}
function afterMill(s: State, seat: Seat, c: Card) {
  if (c.key === 2051) return;
  if (c.key === 2011) essence(s, seat);
  else
    queue(
      s,
      decision(
        seat,
        c,
        "spiritSoul",
        "Put Samurai Spirit or Knight Spirit into Drop",
        "soulPick",
        { optional: true },
      ),
      true,
    );
}
function cocoDraw(s: State, seat: Seat, c: Card) {
  if (s.players[seat].soul.length <= 1)
    payment(
      s,
      seat,
      c,
      [{ flip: 2, vent: 0, outcome: "draw2", value: 1 }],
      true,
      undefined,
      true,
    );
}
function outcome(s: State, seat: Seat, c: Card, op: string) {
  const p = s.players[seat],
    q = s.players[other(seat)],
    u = current(p, c);
  const prompt = (
    name: string,
    title: string,
    mode: Mode,
    opts: Options = {},
  ) => queue(s, decision(seat, c, name, title, mode, opts), true);
  const enemy = (count = 1) =>
    prompt("enemy", "Retire an opposing Ally", "enemy", { remaining: count });
  const search = (n = 0) => {
    const e = decision(seat, c, "deck", "Search your deck", "search02", {
      optional: true,
      bonus: n,
    });
    if (selection(s, e).length) s.steps.unshift(e);
    else shuffleDeck(s, p);
  };
  switch (op) {
    case "turnPower":
      if (u) grant(u, 3, c, "Vent 1");
      break;
    case "phantom":
      if (s.attack) {
        bonus(s, 5);
        (s.attack.approvedData ??= {}).noIntercept = true;
      }
      break;
    case "phantomDiscard":
      prompt("phantom", "Discard to stop intercept", "discard");
      break;
    case "cycloneReturn":
      prompt("cycloneReturn", "Return a normal unit to deck bottom", "option");
      break;
    case "restOnly":
      prompt("restOnly", "Rest a Standing opposing Ally", "freeze");
      break;
    case "standSelf":
      if (u) stand(s, seat, p.field.indexOf(u));
      break;
    case "skyptero": {
      const card = findCard(p.drop, c.id);
      if (card) {
        p.deck.unshift(card);
        draw(p);
      }
      break;
    }
    case "frankMill":
      mill(p, 3);
    // falls through
    case "frank": {
      const card = findCard(p.drop, c.id);
      if (card) rode(s, p, card);
      break;
    }
    case "freeze":
      prompt("freeze", "Freeze an opposing Ally", "freeze");
      break;
    case "refund":
      prompt("counter", "Counter Flip 1", "counter");
      break;
    case "void":
      if (p.hand.length === q.hand.length) {
        draw(p);
        outcome(s, seat, c, "refund");
      } else {
        bonus(s, 5);
        if (p.hand.length < q.hand.length) outcome(s, seat, c, "forceDiscard");
        else if (s.attack) {
          const flags = (s.attack.approvedData ??= {});
          flags.critical = (flags.critical ?? 0) + 1;
        }
      }
      break;
    case "uniteSmall":
      startTop(s, seat, c, 3);
      break;
    case "spirit":
      prompt("spiritCost", "Put a Rested Ally into Soul", "material02");
      break;
    case "flareColumn":
      prompt("flareColumn", "Retire opposing Allies in a column", "option");
      break;
    case "flareRear":
      prompt("flareRear", "Retire an opposing back row Ally", "enemy");
      break;
    case "saverColumn":
      prompt("grant3", "Choose up to two Allies in one column", "grant", {
        optional: true,
        remaining: 2,
        next: "column",
      });
      break;
    case "saver":
      prompt("grant3", "Power +5,000 to up to three Allies", "grant", {
        optional: true,
        remaining: 3,
      });
      break;
    case "flare1":
    case "flare2":
      enemy(op === "flare2" ? 2 : 1);
      break;
    case "blockade":
      if (p.personaSet) {
        if (vulnerable(q).length)
          prompt("enemy", "Retire up to one opposing Ally", "enemy", {
            optional: true,
          });
        else blockade(c, p, q);
        break;
      }
      if (!occupied(q).some((i) => info(q.field[i]!).grade === 2)) {
        if (u) u.critical++;
      } else enemy();
      break;
    case "bass1":
    case "bass3":
    case "negromarl":
      prompt("drop", "Choose from Drop", "drop02", {
        remaining: op === "bass3" ? 3 : 1,
        optional: op === "bass3",
      });
      break;
    case "granblue":
      prompt("sacrifice", "Retire an Ally", "sacrifice");
      break;
    case "unite":
      startTop(s, seat, c, 5);
      break;
    case "paidAct":
      switch (c.key) {
        case 2024:
          if (u) sacrifice(s, p, p.field.indexOf(u), c);
          search();
          break;
        case 2030:
        case 2032:
        case 2064:
          if (u) moveAlly(s, seat, p.field.indexOf(u), "soul");
          if (c.key === 2030 && p.supportSet && p.field[1]?.key === 2004)
            prompt("pongalChoice", "Search or Essence 1", "option");
          else if (c.key === 2030) search();
          else enemy();
          break;
        case 2031:
          prompt("materials", "Put Iron Tail Dragon into Soul", "material02", {
            remaining: 2,
          });
          break;
        case 2039:
        case 2061:
          prompt("power", "Choose a unit", "grant");
          break;
      }
      break;
    case "search":
      search();
      break;
    case "pongal":
      search(3);
      break;
    case "shieldon":
      prompt("chooseZone", "Find Ironclad Dragon, Shieldon", "option");
      break;
    case "invincible":
      for (const i of field(p)) stand(s, seat, i);
      if (u) u.singleDrive = true;
      break;
    case "otherStand":
      prompt("stand", "Stand another Ally", "stand");
      break;
    case "lion":
      prompt("stand", "Stand up to two Allies", "stand", {
        slot: 1,
        remaining: 2,
        optional: true,
      });
      break;
    case "forceDiscard":
      queue(
        s,
        decision(
          other(seat),
          c,
          "discard",
          "Choose a card to discard",
          "discard",
        ),
        true,
      );
      break;
    case "demon":
      prompt("soulEnemy", "Put one opposing Ally into Soul", "enemy");
      break;
    case "demonAll":
      for (const i of occupied(q)) moveAlly(s, other(seat), i, "soul");
      break;
    case "draw":
      draw(p);
      break;
    case "draw2":
      draw(p, 2);
      break;
    case "bird":
      draw(p);
      if (u) grant(u, 3, c, "On place");
      break;
    case "kirara":
      draw(p, u?.approvedData?.stood ? 2 : 1);
      break;
    case "bounce":
      prompt("bounce", "Return another Ally to hand", "bounce");
      break;
    case "brakki":
      bonus(s, 5);
      if (s.attack) s.attack.rush = true;
      break;
    case "panther":
      prompt("panther", "Choose a battle bonus", "option");
      break;
    case "dan":
      prompt("dan", "Put a card from hand into Soul", "handSoul");
      break;
    case "return": {
      const card = findCard(p.drop, c.id);
      if (card) p.hand.push(card);
      break;
    }
    case "cyclone":
      bonus(s, 5);
      break;
    case "gaze":
      bonus(s, 3);
      if (p.deck.length) {
        approvedHook(s, "look", seat, -1, c);
        prompt("peek", "Choose top or bottom", "peek");
      }
      break;
    default:
      throw Error("Unknown early card result " + op);
  }
}

function peek(s: State, seat: Seat, c: Card, next?: string) {
  const p = s.players[seat];
  if (!p.deck.length) return;
  approvedHook(s, "look", seat, -1, c, undefined, 1);
  queue(
    s,
    decision(seat, c, "peek", "Choose top or bottom", "peek", { next }),
    true,
  );
}
function relocate(p: Player, from: number, to: number) {
  if (from >= 0 && from !== 1 && !p.field[to]) {
    p.field[to] = p.field[from];
    p.field[from] = null;
  }
}
export function resolve(s: State, e: Effect, value?: number, copy?: string) {
  const { seat, source, remaining, key: k } = e,
    c = source!,
    p = s.players[seat],
    q = s.players[other(seat)],
    d = e.approved!,
    u = current(p, c);
  const prompt = (op: string, title: string, mode: Mode, opts: Options = {}) =>
    queue(s, decision(seat, c, op, title, mode, opts), true);
  if (value === undefined) {
    if (d.op === "alephMaterial") draw(p);
    if (d.op === "deck") shuffleDeck(s, p);
    if (d.op === "drop" && d.plan) finishPlan(s, seat, c, d.plan, "drop");
    if (d.op === "callPool") nextTop(s, seat, c, d.pool, d.plan, true, d.small);
    if (d.op === "enemy" && k === 2006 && p.personaSet) blockade(c, p, q);
    if (d.op === "millChoice") afterMill(s, seat, c);
    if (d.op === "cocoBottom") cocoDraw(s, seat, c);
    return;
  }
  const i = value;
  mark(p, d.token);
  switch (d.op) {
    case "alephMaterial":
    case "core":
    case "gojoSoul": {
      const material =
        d.op === "core"
          ? p.hand.splice(i, 1)[0]
          : d.op === "gojoSoul"
            ? findCard(p.drop, d.target)
            : p.drop.splice(i, 1)[0];
      if (material) {
        p.soul.push(material);
        approvedHook(s, "soul", seat, -1, material);
        if (d.op === "core") draw(p);
      }
      break;
    }
    case "chooseAct":
      if (i) useExtraAct(s, seat, c, d.slot);
      else
        activate(
          s,
          {
            kind: "skill",
            effect: "approved",
            slot: d.slot,
            target: -1,
            payment: [],
          },
          c,
          true,
        );
      break;
    case "discardOrBottom":
      if (i) prompt("handBottom", "Put one card on deck bottom", "return");
      else prompt("discard", "Discard one card", "discard");
      break;
    case "handBottom":
      p.deck.unshift(p.hand.splice(i, 1)[0]);
      break;
    case "optionalPeek":
      peek(s, seat, c);
      break;
    case "move":
      if (u) relocate(p, p.field.indexOf(u), i);
      break;
    case "moveOther":
      relocate(p, i, d.slot);
      break;
    case "shout":
      if (!i) {
        const card = p.deck.pop()!;
        if (d.next === "hand") p.hand.push(card);
        else {
          p.soul.push(card);
          approvedHook(s, "soul", seat, -1, card);
        }
      }
      break;
    case "pongalChoice":
      if (i) essence(s, seat);
      else outcome(s, seat, c, "search");
      break;
    case "dust":
      essence(s, seat, i);
      break;
    case "blueblood":
      mill(p, 1);
      if (u && info(p.drop.at(-1)!).grade !== info(c).grade)
        grant(u, 3, c, "Different grade");
      break;
    case "nightmare":
      bonus(s, 5);
      break;
    case "cray":
      if (!i) {
        if (u) {
          stand(s, seat, p.field.indexOf(u));
          grant(u, 3, c, "Boosted attack hit");
        }
        break;
      }
    // falls through
    case "personaPower":
      grant(p.field[1]!, 3, c, "Persona bonus");
      break;
    case "extraEssence":
      essence(s, seat);
      break;
    case "millChoice":
      mill(p, i);
      afterMill(s, seat, c);
      break;
    case "spiritSoul":
      p.drop.push(...p.soul.splice(i, 1));
      break;
    case "spiritCost":
      moveAlly(s, seat, i, "soul");
      prompt("drop", "Call up to one of each Spirit", "drop02", {
        optional: true,
        remaining: 2,
      });
      break;
    case "cocoBottom":
      p.deck.unshift(p.soul.splice(i, 1)[0]);
      if (remaining > 1 && p.soul.length)
        prompt(
          "cocoBottom",
          "Put one more Soul card on deck bottom",
          "soulPick",
          { optional: true },
        );
      else cocoDraw(s, seat, c);
      break;
    case "cocoReturn":
      p.deck.unshift(p.hand.splice(i, 1)[0]);
      if (u) grant(u, 5, c, "Last Soul card left");
      break;
    case "frankBoost":
      mill(p, 1);
      prompt("power", "Choose another Ally for Power +3,000", "grant");
      break;
    case "dinoBoost":
      sacrifice(s, p, i, c);
      prompt("dinoTarget", "Choose another unit for Power +3,000", "grant");
      break;
    case "dinoTarget":
      grant(p.field[i]!, 3, c, "Retired a Rested Ally");
      break;
    case "flareRear":
      retire(s, q, i);
      if (i !== 4 && q.field[i - 3])
        grant(q.field[i - 3]!, -5, c, "Back row retired");
      break;
    case "flareColumn": {
      // A column, not individual units, is chosen. Retirement immunity still applies.
      const victims = occupied(q).filter((j) => j % 3 === i && canRetire(q, j));
      const ids = victims.map((j) => q.field[j]!.id);
      for (const slot of victims) retire(s, q, slot);
      if (victims.length === 2 && u) {
        const pending = ids.map((id) => pendingRescue(s, id)).find(Boolean);
        if (pending) {
          pending.onRetire = "drive";
          pending.pool = ids;
          pending.rewardedSource = c;
        } else u.extraDrive = true;
      }
      break;
    }
    case "price": {
      const price = (d.prices as Price[]).find((v) => v.value === i)!;
      if (price.outcome === "freeShieldon")
        prompt("chooseZone", "Find Shieldon to call as Rest", "option", {
          slot: price.slot,
        });
      else if (!price.flip && !price.vent) outcome(s, seat, c, price.outcome);
      else charge(s, seat, c, price, false, undefined, true);
      break;
    }
    case "pay": {
      const price = d.price as Price;
      if (e.mode === "vent") p.drop.push(...p.soul.splice(i, 1));
      else p.damage[i].up = false;
      s.log.push(
        info(c).name +
          " · COST · " +
          (e.mode === "vent" ? "Vent" : "Flip") +
          " 1.",
      );
      if (remaining > 1)
        s.steps.unshift({
          ...e,
          remaining: remaining - 1,
          optional: false,
          approved: { ...d, token: undefined },
        });
      else if (e.mode === "flip" && price.vent)
        charge(s, seat, c, { ...price, flip: 0 }, false, undefined, true);
      else outcome(s, seat, c, price.outcome);
      break;
    }
    case "counterOnce":
    case "counter":
      p.damage[i].up = true;
      if (p.supportSet && k === 54 && !occupied(p).length) peek(s, seat, c);
      break;
    case "discard":
    case "gojo":
    case "phantom":
      p.drop.push(...p.hand.splice(i, 1));
      if (p.supportSet) approvedHook(s, "discard", seat, -1, p.drop.at(-1)!, c);
      if (d.op === "gojo") {
        draw(p);
        if (p.supportSet && p.drop.at(-1)?.key === 4)
          prompt("gojoSoul", "Put Dragonic Overlord into Soul", "option", {
            optional: true,
            target: p.drop.at(-1)!.id,
          });
      }
      if (d.op === "phantom" && s.attack) {
        bonus(s, 5);
        (s.attack.approvedData ??= {}).noIntercept = true;
      }
      break;
    case "materials":
      moveAlly(s, seat, i, "soul");
      if (remaining === 2)
        prompt(
          "materials",
          k === 2002
            ? "Put Knight Spirit into Soul"
            : "Put Gattling Claw Dragon into Soul",
          "material02",
        );
      else if (k === 2002) {
        const card = findCard(p.drop, c.id);
        if (card) rode(s, p, card, 5);
      } else {
        if (p.supportSet) approvedHook(s, "soulPair", seat, 2, c);
        outcome(s, seat, c, "search");
      }
      break;
    case "bindTwin":
      p.bound.push(...p.drop.splice(i, 1));
      prompt("place", "Call Dancing Cutlass as Rest", "circle", {
        target: c.id,
        sourceZone: "drop",
      });
      break;
    case "sacrifice":
      sacrifice(s, p, i, c);
      prompt("place", "Call from Drop", "circle", {
        target: c.id,
        sourceZone: "drop",
      });
      break;
    case "dino":
      sacrifice(s, p, i, c);
      if (remaining > 1) prompt("dino", "Retire another Ally", "sacrifice");
      else {
        const card = findCard(p.hand, c.id);
        if (card) rode(s, p, card, 5);
      }
      break;
    case "sonic": {
      const attacked = p.supportSet && p.field[i]?.approvedData?.attacked;
      sacrifice(s, p, i, c);
      if (attacked) peek(s, seat, c, "draw");
      else draw(p);
      break;
    }
    case "cannon": {
      const move = p.supportSet && dinosaur(p.field[i]!);
      sacrifice(s, p, i, c, false);
      if (u) grant(u, 5, c, "Ally retired");
      if (move)
        prompt(
          "moveOther",
          "Move another Ally to the vacated circle",
          "grant",
          { optional: true, slot: i },
        );
      break;
    }
    case "deathrex": {
      const refund = p.personaSet && p.field[i]?.approvedData?.attacked;
      sacrifice(s, p, i, c);
      if (u) grant(u, 5, c, "Ally retired");
      prompt("enemy", "Retire an opposing Ally", "enemy", {
        optional: !!p.personaSet,
        next: refund ? "refund" : undefined,
      });
      break;
    }
    case "grant3":
    case "stand": {
      const stood = d.op === "stand" && p.field[i]?.rest;
      if (d.op === "stand") {
        const target = p.field[i]!;
        if (
          p.supportSet &&
          k === 30 &&
          p.supportTurn?.personaStood?.includes(target.id)
        )
          grant(target, 3, c, "Stood by Persona");
        stand(s, seat, i);
        if (p.supportSet && stood && d.stood && u === p.field[1])
          approvedHook(s, "personaStandPair", seat, 2, c);
      } else {
        grant(p.field[i]!, 5, c, "Soul Saver");
        if (
          p.personaSet &&
          u &&
          new Set<number>([...(d.picks ?? []), i].map((n) => n % 3)).size === 3
        )
          u.critical++;
      }
      if (remaining > 1) {
        const repeat = {
          ...e,
          remaining: remaining - 1,
          approved: {
            ...d,
            picks: [...(d.picks ?? []), i],
            ...(p.supportSet && stood ? { stood: true } : {}),
          },
        };
        queue(s, repeat, true);
      }
      break;
    }
    case "power": {
      const target = p.field[i]!;
      const amount =
        d.bonus ??
        ([37, 60, 2028, 2053, 2061, 2075].includes(k) ||
        (k === 2062 && target.key !== 2016)
          ? 3
          : 5);
      if (k === 2061 && u) grant(u, 3, c, "Blazing Core Dragon");
      grant(target, amount, c, "Skill");
      if (k === 2028 && remaining > 1)
        prompt("power", "Power +3,000 to another unit", "grant", {
          optional: true,
          picks: [i],
        });
      if (p.supportSet && k === 2062 && i !== 1 && p.damage.length === 5)
        prompt("personaPower", "Power +3,000 to your Persona", "option", {
          optional: true,
        });
      if (k === 2080 || k === 2039)
        (target.approvedData ??= {}).retireDraw = fresh(c);
      break;
    }
    case "orderTop":
      if (i === 1) p.deck.push(p.deck.splice(-2, 1)[0]);
      break;
    case "peek":
      if (i === 1) p.deck.unshift(p.deck.pop()!);
      if (d.next === "draw") draw(p);
      break;
    case "enemy": {
      const target = q.field[i]!;
      retire(s, q, i);
      const pending = pendingRescue(s, target.id);
      if (pending && d.next === "refund") {
        pending.onRetire = "refund";
        pending.rewardedSource = c;
        break;
      }
      if (k === 2005 && u) grant(u, 5, c, "Retired an opposing Ally");
      if (k === 2006 && p.personaSet) blockade(c, p, q);
      if (d.next === "refund") outcome(s, seat, c, "refund");
      if (remaining > 1) prompt("enemy", "Retire one more Ally", "enemy");
      break;
    }
    case "restOnly":
    case "freeze": {
      const victim = q.field[i]!;
      if (d.op === "freeze") victim.frozen = true;
      if (!victim.rest) {
        victim.rest = true;
        approvedHook(s, "rest", other(seat), i, victim);
      }
      if (p.supportSet && k === 2076 && i >= 3 && u && u !== p.field[1])
        prompt("move", "Move to an open back row circle", "circle", {
          optional: true,
        });
      break;
    }
    case "soulEnemy": {
      const grade = info(q.field[i]!).grade;
      moveAlly(s, other(seat), i, "soul");
      if (p.supportSet) (p.supportTurn ??= {}).opponentSoul = true;
      if (p.personaSet && u && grade) {
        essence(s, seat, grade);
        grant(u, 3 * grade, c, "Consumed opposing Ally");
        if (grade >= 3) u.critical++;
      }
      break;
    }
    case "cycloneReturn":
      p.deck.unshift(...p.drop.splice(i, 1));
      bonus(s, 5);
      break;
    case "wonder":
      p.deck.unshift(...p.drop.splice(i, 1));
      if (u) grant(u, 5, c, "On place");
      if (p.supportSet && info(p.deck[0]).grade >= 2)
        prompt("extraEssence", "Essence 1", "option", { optional: true });
      break;
    case "chooseZone":
      if (i && d.slot !== undefined) {
        if (p.deck.some((x) => x.key === 67))
          prompt("deck", "Search for Shieldon", "search02", {
            optional: true,
            slot: d.slot,
          });
        else shuffleDeck(s, p);
      } else if (i) outcome(s, seat, c, "search");
      else
        prompt("drop", "Choose Shieldon from Drop", "drop02", {
          optional: true,
          bonus: 3,
          slot: d.slot,
        });
      break;
    case "drop":
    case "deck": {
      const zone = d.op as "deck" | "drop";
      const selected = p[zone]
        .filter(
          (x) =>
            x.key === i &&
            (!copy || x.id === copy) &&
            !d.plan?.some((v: { id: string }) => v.id === x.id),
        )
        .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))[0];
      if (!selected) break;
      if ([2024, 2030, 2031].includes(k)) {
        const x = findCard(p.deck, selected.id)!;
        if (k === 2031) rode(s, p, x, 5);
        else {
          revealed(s, seat, c, x);
          p.hand.push(x);
        }
        shuffleDeck(s, p);
        break;
      }
      if (k === 34) revealed(s, seat, c, selected);
      prompt(
        k === 2011 || k === 2002 ? "multiPlace" : "place",
        "Choose an Ally circle",
        "circle",
        {
          sourceZone: zone,
          target: selected.id,
          bonus: k === 34 ? 3 : d.bonus,
          slot: d.slot,
          plan: d.plan,
          remaining,
        },
      );
      break;
    }
    case "place": {
      const zone = d.sourceZone as "drop" | "deck";
      const selected = findCard(p[zone], d.target);
      if (selected) {
        place(s, p, selected, i, zone);
        if (k === 2025 || (k === 34 && d.slot !== undefined)) {
          p.field[i]!.rest = true;
          if (p.supportSet && zone === "drop")
            approvedHook(s, "restDropCall", seat, i, p.field[i]!, c);
        }
        if (p.supportSet && k === 2023 && i >= 3 && info(selected).grade <= 1)
          grant(p.field[i]!, 3, c, "Back row call");
        if (
          p.supportSet &&
          k === 2025 &&
          new Set(p.drop.filter((x) => !isOrder(x)).map((x) => info(x).grade))
            .size >= 3
        )
          prompt("extraEssence", "Essence 1", "option", { optional: true });
        if (d.bonus) grant(p.field[i]!, d.bonus, c, "Special call");
      }
      if (zone === "deck" && k !== 2027) shuffleDeck(s, p);
      break;
    }
    case "multiPlace": {
      const plan = [...(d.plan ?? []), { id: d.target, slot: i }];
      if (d.sourceZone === "drop") {
        const again = decision(
          seat,
          c,
          "drop",
          "Choose another unit from Drop",
          "drop02",
          { plan, remaining: remaining - 1, optional: true },
        );
        if (
          remaining > 1 &&
          (k !== 2002 || plan.length < open(p).length) &&
          selection(s, again).length
        )
          s.steps.unshift(again);
        else finishPlan(s, seat, c, plan, "drop");
      } else nextTop(s, seat, c, d.pool, plan, false, d.small);
      break;
    }
    case "callPool":
      prompt("multiPlace", "Choose an Ally circle", "circle", {
        sourceZone: "deck",
        target: poolCards(p, e)[i].id,
        plan: d.plan,
        pool: d.pool,
        small: d.small,
      });
      break;
    case "bottom": {
      const id = poolCards(p, e)[i].id;
      p.deck.unshift(findCard(p.deck, id)!);
      nextTop(
        s,
        seat,
        c,
        d.pool.filter((x: string) => x !== id),
        d.plan,
        true,
        d.small,
      );
      break;
    }
    case "sky":
      moveAlly(s, seat, i, "soul");
      prompt("skyCall", "Call from hand", "handCall", {
        optional: true,
        slot: i,
      });
      break;
    case "skyCall":
      place(s, p, p.hand.splice(i, 1)[0], d.slot, "hand");
      break;
    case "driveCall":
      if (s.attack) s.attack.driveCall = i;
      break;
    case "bounce":
      moveAlly(s, seat, i, "hand");
      if (k === 2036) {
        draw(p);
        if (p.supportSet && u?.approvedData?.personaCall)
          discardOrBottom(s, seat, c);
        else prompt("discard", "Discard one card", "discard");
      }
      break;
    case "dan": {
      const x = p.hand.splice(i, 1)[0];
      p.soul.push(x);
      approvedHook(s, "soul", seat, -1, x);
      outcome(s, seat, c, "search");
      break;
    }
    case "ruin":
      mill(p, 2);
      bonus(
        s,
        p.drop.length >= 10 ||
          (p.supportSet &&
            p.drop.slice(-2).some((x) => [2050, 2052].includes(x.key)))
          ? 5
          : 3,
      );
      break;
    case "shade":
      mill(p, 2);
      bonus(s, 5);
      break;
    case "panther":
      bonus(s, i);
      if (i === 10 && u) (u.approvedData ??= {}).soulAtClose = true;
      break;
    default:
      throw Error("Unknown early card step " + d.op);
  }
}

export function previewAttack(
  s: State,
  from: number,
  to: number | undefined,
  boost: boolean,
) {
  const p = s.players[s.active],
    q = s.players[other(s.active)],
    front = p.field[from]?.key,
    rear = boost ? p.field[from + 3]?.key : undefined;
  let add = 0;
  switch (front) {
    case 18:
      if (
        p.supportSet &&
        from !== 1 &&
        (p.supportTurn?.looked ?? 0) >= 5 &&
        !used(p, once(p.field[from]!, 2, true))
      )
        add += 3;
      break;
    case 29:
      if (boost) add += 5;
      break;
    case 33:
      if (!p.personaSet || from === 1) add += 5;
      break;
    case 35:
      if (!p.personaSet && from === 1)
        add +=
          p.hand.length > q.hand.length
            ? 3
            : p.hand.length < q.hand.length
              ? 5
              : 0;
      break;
    case 68:
      add += p.hand.length > q.hand.length ? 5 : 3;
      break;
    case 2004:
      if (to === 1 && (!p.personaSet || from === 1)) add += 3;
      break;
    case 2009:
      if (from === 1 && boost) add += 5;
      break;
    case 2038:
      if (boost) add += 3;
      break;
  }
  if (
    (rear === 31 && front === 30) ||
    (rear === 50 && front === 23) ||
    (rear === 72 && front === 71)
  )
    add += 5;
  if (rear === 32) add += 3;
  return add;
}
function cyclone(s: State, seat: Seat, u: Unit) {
  const p = s.players[seat];
  if (p.supportSet && u.approvedData?.origin === "deck" && p.drop.some(normal))
    payment(
      s,
      seat,
      u,
      [
        { flip: 0, vent: 1, outcome: "cyclone", value: 1 },
        {
          flip: 0,
          vent: 0,
          outcome: "cycloneReturn",
          value: 0,
          label: "Return a normal unit from Drop",
        },
      ],
      true,
    );
  else auto(s, seat, u, 0, 1, "cyclone");
}
function onAttack(s: State, seat: Seat, slot: number, u: Unit) {
  const p = s.players[seat],
    q = s.players[other(seat)],
    a = s.attack!,
    rear = a.boost ? p.field[slot + 3] : null;
  let extra = previewAttack(s, slot, a.to, a.boost);
  if (u.key === 29 && a.boost) {
    extra -= 5;
    grant(u, 5, u, "Boosted");
  }
  bonus(s, extra);
  switch (u.key) {
    case 18:
      if (p.supportSet && extra) mark(p, once(u, 2, true));
      break;
    case 33:
      if (slot === 1 && (!p.personaSet || !used(p, once(u, 1))))
        queue(
          s,
          decision(
            seat,
            u,
            "deathrex",
            "Retire an Ally to retire an opposing Ally",
            "sacrifice",
            { optional: true, token: p.personaSet ? once(u, 1) : undefined },
          ),
        );
      break;
    case 35:
      if (p.personaSet) {
        if (slot === 1 && a.to === 1)
          auto(s, seat, u, 1, 0, "void", once(u, 0));
      } else if (slot === 1 && q.hand.length)
        auto(s, seat, u, 1, 0, "forceDiscard");
      break;
    case 2002:
      if (
        p.personaSet &&
        slot === 1 &&
        a.to === 1 &&
        occupied(p).some((i) => p.field[i]!.rest)
      )
        auto(s, seat, u, 1, 0, "spirit", once(u, 1));
      break;
    case 74:
      if (slot !== 1) auto(s, seat, u, 0, 1, "brakki");
      break;
    case 2003:
      queue(
        s,
        decision(seat, u, "ruin", "Send two from deck to Drop", "option", {
          optional: true,
        }),
      );
      break;
    case 2005:
      if (!p.personaSet && first(p, u)) essence(s, seat);
      break;
    case 2022:
      if (slot !== 1) auto(s, seat, u, 0, 1, "panther");
      break;
    case 2043:
      if (slot !== 1) cyclone(s, seat, u);
      break;
    case 2066:
      auto(s, seat, u, 0, 1, "gaze", once(u, 0));
      break;
  }
  if (!rear) return;
  switch (rear.key) {
    case 72:
      if (p.supportSet && u.key === 36 && p.supportTurn?.opponentSoul)
        queue(
          s,
          decision(
            seat,
            rear,
            "nightmare",
            "Power +5,000 to Demon Eater",
            "option",
            { optional: true },
          ),
        );
      break;
    case 32:
      rear.recycle = true;
      break;
    case 2023:
      if (slot === 1 && p.hand.length && open(p).length)
        auto(s, seat, rear, 1, 0, "dan", once(rear, 0));
      break;
    case 2043:
      cyclone(s, seat, rear);
      break;
    case 2051:
      if (slot === 1)
        queue(
          s,
          decision(
            seat,
            rear,
            "shade",
            "Send two from deck to Drop",
            "option",
            { optional: true },
          ),
        );
      break;
    case 2077:
      if (
        p.supportSet &&
        occupied(q).filter((i) => q.field[i]!.frozen).length >= 2 &&
        p.soul.length
      ) {
        payment(
          s,
          seat,
          rear,
          [
            { flip: 0, vent: 1, outcome: "phantom", value: 1 },
            ...(p.hand.length
              ? [
                  {
                    flip: 0,
                    vent: 0,
                    outcome: "phantomDiscard",
                    value: 0,
                    label: "Discard a card",
                  },
                ]
              : []),
          ],
          true,
        );
        break;
      }
      queue(
        s,
        decision(
          seat,
          rear,
          "phantom",
          "Discard to stop intercept",
          "discard",
          { optional: true },
        ),
      );
      break;
  }
}
function onHit(s: State, seat: Seat, slot: number, u: Unit) {
  const p = s.players[seat],
    q = s.players[other(seat)],
    a = s.attack!,
    rear = a.boost ? p.field[slot + 3] : null;
  if (p.supportSet && a.to !== 1) {
    for (const i of occupied(p)) {
      const watcher = p.field[i]!;
      if (i !== slot && watcher.key === 41 && first(p, watcher, 1, true))
        grant(watcher, 5, watcher, "Another unit hit an Ally");
    }
  }
  switch (u.key) {
    case 28:
      if (slot === 1) auto(s, seat, u, 3, 6, "invincible", once(u, 1));
      break;
    case 30:
      if (rear?.key === 31) auto(s, seat, u, 1, 0, "otherStand");
      break;
    case 36:
      if (!p.personaSet && occupied(q).length)
        payment(
          s,
          seat,
          u,
          [
            { flip: 2, vent: 4, outcome: "demon", value: 2 },
            { flip: 4, vent: 8, outcome: "demonAll", value: 4 },
          ],
          true,
          once(u, 1),
        );
      break;
    case 40:
      queue(
        s,
        decision(seat, u, "counterOnce", "Counter Flip 1", "counter", {
          token: once(u, 0),
        }),
      );
      if (slot !== 1)
        queue(
          s,
          decision(seat, u, "power", "Power +5,000 to an Ally", "grant"),
        );
      break;
    case 71:
      if (info(q.field[a.to]!).grade >= 3) essence(s, seat, 2);
      else if (
        p.supportSet &&
        p.supportTurn?.opponentSoul &&
        p.deck.length >= 2
      )
        queue(s, decision(seat, u, "dust", "Essence 1 or 2", "option"));
      else essence(s, seat);
      break;
    case 2001:
      if (slot !== 1)
        queue(
          s,
          decision(seat, u, "sky", "Move this unit into Soul", "dive", {
            optional: true,
          }),
        );
      break;
    case 2008:
      if (slot === 1) auto(s, seat, u, 2, 0, "lion", once(u, 1));
      else auto(s, seat, u, 1, 0, "otherStand", once(u, 0));
      break;
    case 2018:
      auto(s, seat, u, 1, 0, "kirara", once(u, 0));
      break;
    case 2020:
      if (allyTargets(p, u).length)
        auto(s, seat, u, 0, 1, "bounce", once(u, 0));
      break;
    case 2038:
      auto(s, seat, u, 0, 2, "draw", once(u, 1));
      break;
  }
  if (!rear) return;
  switch (rear.key) {
    case 46:
      if (u.key === 2 && first(p, rear, 1))
        queue(s, decision(seat, rear, "stand", "Stand another Ally", "stand"));
      break;
    case 66:
      if (!used(p, once(rear, 0)))
        queue(
          s,
          decision(
            seat,
            rear,
            "sonic",
            "Retire another Ally to draw",
            "sacrifice",
            { optional: true, token: once(rear, 0) },
          ),
        );
      break;
    case 69:
      if (p.supportSet && q.hand.length && p.hand.length === q.hand.length)
        payment(
          s,
          seat,
          rear,
          [
            { flip: 1, vent: 0, outcome: "forceDiscard", value: 1 },
            { flip: 0, vent: 2, outcome: "forceDiscard", value: 2 },
          ],
          true,
          once(rear, 0),
        );
      else if (q.hand.length)
        auto(s, seat, rear, 1, 0, "forceDiscard", once(rear, 0));
      break;
    case 2044:
      if (first(p, rear)) {
        const stood = rear.rest;
        stand(s, seat, slot + 3);
        if (p.supportSet && stood && slot === 1)
          queue(
            s,
            decision(
              seat,
              rear,
              "move",
              "Move to an open back row circle",
              "circle",
              { optional: true },
            ),
          );
      }
      break;
    case 2063:
      if (a.to !== 1 && first(p, rear, 1)) stand(s, seat, slot + 3);
      break;
    case 2072:
      if (first(p, rear)) {
        if (p.supportSet) {
          queue(
            s,
            decision(
              seat,
              rear,
              "cray",
              "Stand or power your Persona",
              "option",
            ),
          );
          break;
        }
        stand(s, seat, slot + 3);
        grant(rear, 3, rear, "Boosted attack hit");
      }
      break;
  }
}
function onPlacement(s: State, seat: Seat, slot: number, u: Unit) {
  const p = s.players[seat],
    q = s.players[other(seat)],
    isAlly = slot !== 1;
  if (isAlly)
    for (const i of occupied(p)) {
      const supporter = p.field[i]!;
      if (
        i !== slot &&
        slot % 3 === i % 3 &&
        supporter.key === 42 &&
        first(p, supporter)
      ) {
        grant(supporter, 3, supporter, "Ally placed in column");
        auto(s, seat, supporter, 1, 0, "draw");
      }
    }
  const prompt = (
    name: string,
    title: string,
    mode: Mode,
    opts: Options = {},
  ) => queue(s, decision(seat, u, name, title, mode, opts));
  const battle =
    p.supportSet &&
    isAlly &&
    s.active === seat &&
    ["battle", "guard", "drive", "damage"].includes(s.phase);
  if (p.supportSet && isAlly && u.approvedData?.personaCall) {
    for (const i of occupied(p)) {
      if (i === slot || i % 3 !== slot % 3) continue;
      const watcher = p.field[i]!;
      if (
        ((watcher.key === 44 && u.key === 2) ||
          (watcher.key === 2079 && i === slot + 3 && info(u).grade === 0)) &&
        first(p, watcher, 1, true)
      )
        grant(u, 3, watcher, "Persona called in column");
    }
  }
  switch (u.key) {
    case 38:
      if (p.supportSet && isAlly && u.approvedData?.origin === "drop")
        prompt("blueblood", "Send the top card to Drop", "option", {
          optional: true,
          token: once(u, 1, true),
        });
      break;
    case 2022:
      if (
        p.supportSet &&
        isAlly &&
        u.approvedData?.personaCall &&
        s.phase === "drive"
      )
        prompt("move", "Move to an open front row circle", "circle", {
          optional: true,
          token: once(u, 1, true),
        });
      break;
    case 2031:
      if (p.supportSet && isAlly && p.field[1]?.key === 2005)
        prompt(
          "core",
          "Put a grade 1 or lower card into Soul to draw",
          "handSoul",
          { optional: true, token: once(u, 1, true) },
        );
      break;
    case 2050:
      if (
        battle &&
        u.approvedData?.origin === "drop" &&
        occupied(p).some((i) => p.field[i]!.key === 2052) &&
        first(p, u, 1, true)
      )
        grant(u, 5, u, "Called beside Knight Spirit");
      break;
    case 37:
      if (
        p.personaSet &&
        isAlly &&
        allyTargets(p, u).length &&
        !used(p, once(u, 1, true))
      )
        prompt(
          "frankBoost",
          "Send top card to Drop for Power +3,000",
          "option",
          { optional: true, token: once(u, 1, true) },
        );
      break;
    case 2069:
      if (p.personaSet && isAlly && !used(p, once(u, 1, true)))
        prompt(
          "dinoBoost",
          "Retire a Rested Ally for Power +3,000",
          "sacrifice",
          { optional: true, token: once(u, 1, true) },
        );
      break;
    case 2002:
      if (p.personaSet && !isAlly) {
        if (p.deck.length)
          prompt("millChoice", "Send up to three cards to Drop", "option", {
            optional: true,
          });
        else afterMill(s, seat, u);
      }
      break;
    case 59:
      if (p.supportSet && !p.damage.some((d) => !d.up))
        prompt("extraEssence", "Essence 1", "option", { optional: true });
      else prompt("counter", "Counter Flip 1", "counter");
      break;
    case 62:
      if (
        isAlly &&
        p.supportSet &&
        !p.damage.some((d) => !d.up) &&
        info(p.field[1]!).name.includes("Blau")
      )
        prompt("optionalPeek", "Look at the top card", "option", {
          optional: true,
        });
      else if (isAlly) prompt("counter", "Counter Flip 1", "counter");
      break;
    case 74:
      if (isAlly && u.approvedData?.origin === "deck")
        grant(u, 5, u, "Called from deck");
      break;
    case 75:
      if (isAlly)
        prompt("wonder", "Return a normal unit to deck bottom", "option", {
          optional: true,
        });
      break;
    case 79:
      if (
        p.supportSet &&
        p.field[1]?.key === 4032 &&
        targetable(q).some((i) => !q.field[i]!.rest)
      )
        payment(
          s,
          seat,
          u,
          [
            {
              flip: 0,
              vent: 0,
              outcome: "restOnly",
              value: 0,
              label: "Rest a Standing Ally",
            },
            ...(targetable(q).some((i) => q.field[i]!.rest)
              ? [
                  {
                    flip: 1,
                    vent: 0,
                    outcome: "freeze",
                    value: 1,
                    label: "Flip 1 to freeze a Rested Ally",
                  },
                ]
              : []),
          ],
          true,
        );
      else if (targetable(q).some((i) => q.field[i]!.rest))
        auto(s, seat, u, 1, 0, "freeze");
      break;
    case 2001:
      grant(u, 5, u, "On place");
      break;
    case 2007:
      if (p.personaSet && !isAlly && p.soul.length)
        prompt(
          "cocoBottom",
          "Put up to two Soul cards on deck bottom",
          "soulPick",
          { optional: true, remaining: 2 },
        );
      else if (!isAlly && p.soul.length <= 1) auto(s, seat, u, 2, 0, "draw2");
      break;
    case 2012:
      payment(
        s,
        seat,
        u,
        [
          { flip: 2, vent: 0, outcome: "negromarl", value: 2 },
          { flip: 1, vent: 1, outcome: "negromarl", value: 1 },
        ],
        true,
        once(u, 0, true),
      );
      break;
    case 2025:
      if (isAlly) auto(s, seat, u, 0, 2, "draw", once(u, 0, true));
      break;
    case 2027: {
      const top = p.deck.at(-1);
      if (top) {
        revealed(s, seat, u, top);
        if (!isOrder(top))
          prompt("place", "Call the revealed unit", "circle", {
            sourceZone: "deck",
            target: top.id,
            bonus: 3,
          });
        else p.deck.unshift(p.deck.pop()!);
      }
      break;
    }
    case 2029:
      payment(
        s,
        seat,
        u,
        [
          {
            flip: 2,
            vent: 0,
            outcome: "search",
            value: 2,
            label: "Flip 2 · High Beast",
          },
          {
            flip: 1,
            vent: 0,
            outcome: "pongal",
            value: 1,
            label:
              p.supportSet && info(p.field[1]!).name.includes("Garmore")
                ? "Flip 1 · Pongal, Snogal or Brugal +3,000"
                : "Flip 1 · Pongal +3,000",
          },
        ],
        true,
      );
      break;
    case 2033:
      if (isAlly && p.supportSet && p.soul.length === 1)
        auto(s, seat, u, 0, 1, "draw");
      else if (isAlly) auto(s, seat, u, 0, 2, "bird");
      break;
    case 2036:
      if (!used(p, once(u, 1, true)))
        prompt("bounce", "Return another normal Ally", "bounce", {
          optional: true,
          token: once(u, 1, true),
        });
      break;
    case 2037:
      if (isAlly) auto(s, seat, u, 0, 1, "draw", once(u, 0, true));
      break;
    case 2042:
      if (first(p, u, 0, true)) startTop(s, seat, u, 2);
      break;
    case 2045:
      if (isAlly && ["guard", "battle", "drive", "damage"].includes(s.phase))
        grant(u, 5, u, "Battle phase");
      break;
    case 2052:
      if (isAlly && u.approvedData?.origin === "drop") {
        grant(u, 5, u, "Called from Drop");
        (u.approvedData ??= {}).bottom = true;
      }
      break;
    case 2062:
      if (isAlly) prompt("power", "Choose a unit", "grant");
      break;
    case 2070:
      prompt("cannon", "Retire another Ally", "sacrifice");
      break;
    case 2075:
      if (
        battle &&
        new Set(field(p).map((i) => info(p.field[i]!).name)).size ===
          field(p).length
      )
        prompt("power", "Power +5,000 to another unit", "grant", { bonus: 5 });
      else if (isAlly) prompt("power", "Power +3,000 to another unit", "grant");
      break;
    case 2076:
      if (occupied(q).length) auto(s, seat, u, 1, 0, "freeze");
      break;
  }
}
function supportEvent(
  s: State,
  kind: string,
  seat: Seat,
  slot: number,
  c: Card,
  prev?: Card,
) {
  const p = s.players[seat],
    q = s.players[other(seat)];
  function grantOnce(
    owner: Player,
    key: number,
    index: number,
    amount: number,
    reason: string,
  ) {
    const watcher = occupied(owner)
      .map((i) => owner.field[i]!)
      .find((x) => x.key === key);
    if (watcher && first(owner, watcher, index, true))
      grant(watcher, amount, watcher, reason);
  }
  switch (kind) {
    case "vent":
      if (s.active === seat && s.phase === "main" && slot >= 3)
        grantOnce(p, 2015, 1, 5, "Three or more left Soul");
      break;
    case "counterDrive":
      grantOnce(p, 26, 1, 3, "Counter Flip during drive");
      break;
    case "discard":
      if (prev && prev.id === q.field[1]?.id)
        grantOnce(q, 68, 1, 3, "Opponent discarded by Persona");
      break;
    case "personaRest":
      if (c.key === 60 && slot !== 1 && first(p, c, 1, true))
        queue(
          s,
          decision(
            seat,
            c,
            "power",
            "Power +3,000 to a Standing Ally",
            "grant",
          ),
        );
      break;
    case "personaStand": {
      const queen = p.field[slot + 3];
      if (slot !== 1 && c.key === 30 && queen?.key === 31 && queen.rest)
        auto(s, seat, queen, 0, 1, "standSelf", once(queen, 1, true));
      break;
    }
    case "personaStandPair":
      if (slot >= 2)
        for (const i of occupied(p)) {
          const watcher = p.field[i]!;
          if (watcher.key === 2040 && watcher.rest)
            auto(s, seat, watcher, 0, 1, "standSelf", once(watcher, 1, true));
        }
      break;
    case "soulPair":
      if (slot < 2) break;
      // A single Soul event has already queued Barron's once-per-turn choice.
      for (const step of s.steps) {
        const events = step.kind === "priority" ? step.options : [step];
        for (const e of events)
          if (
            e.kind === "effect" &&
            e.key === 2028 &&
            e.seat === seat &&
            e.approved?.op === "power" &&
            !e.approved.picks
          ) {
            e.optional = true;
            e.remaining = 2;
            e.approved.label = "Power +3,000 to up to two other units";
          }
      }
      break;
    case "retire":
      if (
        s.active !== seat &&
        s.phase === "main" &&
        q.supportTurn?.personaRetires === 2
      )
        grantOnce(q, 2016, 2, 3, "Second opposing Ally retired by Persona");
      break;
    case "close": {
      const a = s.attack!;
      if (a.to < 3) break;
      if (
        c.key === 23 &&
        slot !== 1 &&
        !p.field[1]!.rest &&
        s.battles?.at(-1)?.outcome === "Ally retired" &&
        first(p, c, 2, true)
      )
        grant(p.field[1]!, 3, c, "Hit a back row Ally");
      const rear = a.boost ? p.field[slot + 3] : null;
      if (rear?.key === 50)
        queue(
          s,
          decision(
            seat,
            rear,
            "move",
            "Move to an open back row circle",
            "circle",
            { optional: true },
          ),
        );
      break;
    }
  }
}
export function hook(
  s: State,
  kind: string,
  seat: Seat,
  slot: number,
  c: Card,
  prev?: Card,
) {
  const p = s.players[seat],
    q = s.players[other(seat)],
    u = p.field[slot];
  if (p.supportSet) supportEvent(s, kind, seat, slot, c, prev);
  switch (kind) {
    case "seifried":
      if (p.personaSet && c.key === 2009)
        auto(s, seat, c, 0, 1, "refund", once(c, 2));
      break;
    case "emptySoul":
      if (
        p.personaSet &&
        s.phase === "main" &&
        s.active === seat &&
        p.field[1]?.key === 2007 &&
        !p.soul.length &&
        first(p, p.field[1], 2)
      ) {
        draw(p);
        queue(
          s,
          decision(
            seat,
            p.field[1],
            "cocoReturn",
            "Put one card on deck bottom",
            "return",
          ),
        );
      }
      break;
    case "main":
      if (c.key === 28) {
        essence(s, seat);
        queue(s, decision(seat, c, "counter", "Counter Flip 1", "counter"));
        if (p.personaSet && p.damage.length >= 4)
          queue(
            s,
            decision(seat, c, "extraEssence", "Essence 1 again", "option", {
              optional: true,
            }),
          );
      } else if (p.personaSet && c.key === 2011) {
        if (p.deck.length)
          queue(
            s,
            decision(
              seat,
              c,
              "millChoice",
              "Send up to two cards to Drop",
              "option",
              { optional: true },
            ),
          );
      } else if (p.personaSet && [36, 2005].includes(c.key)) {
        essence(s, seat);
      } else if ([36, 2011, 2021].includes(c.key)) {
        essence(s, seat);
        grant(p.field[1]!, 5, c, "Main phase");
      }
      break;
    case "attack":
      if (u) onAttack(s, seat, slot, u);
      break;
    case "hit":
      if (u) onHit(s, seat, slot, u);
      break;
    case "close":
      if (u?.approvedData?.soulAtClose && slot !== 1)
        moveAlly(s, seat, slot, "soul");
      break;
    case "placement":
      if (u) onPlacement(s, seat, slot, u);
      break;
    case "drive":
      if (
        p.field[1]?.key === 2009 &&
        (info(c).grade === 3 || (p.personaSet && info(c).grade === 2)) &&
        !isOrder(c)
      )
        queue(
          s,
          decision(
            seat,
            p.field[1],
            "driveCall",
            "Call to an open Ally circle",
            "circle",
            { optional: true },
          ),
        );
      break;
    case "retire":
      if (
        c.key === 34 &&
        p.supportSet &&
        prev &&
        prev.id === p.field[1]?.id &&
        open(p).some((i) => i !== slot)
      )
        payment(
          s,
          seat,
          c,
          [
            { flip: 1, vent: 0, outcome: "shieldon", value: 1 },
            {
              flip: 0,
              vent: 0,
              outcome: "freeShieldon",
              value: 0,
              slot,
              label: "Call Shieldon as Rest to a different open circle",
            },
          ],
          true,
        );
      else if (c.key === 34) auto(s, seat, c, 1, 0, "shieldon");
      if (c.key === 2034)
        payment(
          s,
          seat,
          c,
          [
            { flip: 1, vent: 0, outcome: "return", value: 1 },
            { flip: 0, vent: 1, outcome: "return", value: 2 },
            ...(p.supportSet && (c as Unit).approvedData?.attacked
              ? [
                  {
                    flip: 0,
                    vent: 0,
                    outcome: "skyptero",
                    value: 3,
                    label: "Put on deck bottom and draw",
                  },
                ]
              : []),
          ],
          true,
        );
      if (c.key === 2035) auto(s, seat, c, 1, 0, "return");
      for (const i of field(q)) {
        const watcher = q.field[i]!;
        if (
          watcher.key === 52 &&
          i !== 1 &&
          i % 3 === slot % 3 &&
          first(q, watcher, 1)
        )
          stand(s, other(seat), i);
        if (watcher.key === 2016 && s.active !== seat && s.phase === "main")
          grant(watcher, 3, watcher, "Opposing Ally retired");
      }
      break;
    case "look":
      for (const i of occupied(p)) {
        const watcher = p.field[i]!;
        if (watcher.key === 56 && first(p, watcher, 1))
          grant(p.field[1]!, 3, watcher, "Looked at deck top");
      }
      break;
    case "essence":
    case "soul":
      for (const i of occupied(p)) {
        const watcher = p.field[i]!;
        if (watcher.key === 2015 && first(p, watcher))
          grant(watcher, 3, watcher, "Card entered Soul");
        if (watcher.key === 2028 && first(p, watcher))
          queue(
            s,
            decision(
              seat,
              watcher,
              "power",
              "Power +3,000 to another unit",
              "grant",
            ),
          );
      }
      break;
    case "stand":
      if (slot === 1 || !u) break;
      if (c.key === 2040 && first(p, c)) grant(u, 5, c, "Stood by an ability");
      if (c.key === 64 && first(p, c, 1)) {
        draw(p);
        queue(s, decision(seat, c, "discard", "Discard a card", "discard"));
      }
      for (const i of occupied(p)) {
        const watcher = p.field[i]!;
        if (i % 3 === slot % 3 && watcher.key === 63 && first(p, watcher, 1))
          grant(u, 3, watcher, "Ally stood in column");
      }
      break;
    case "end":
      for (const i of occupied(p)) {
        const unit = p.field[i]!;
        if (unit.approvedData?.retireDraw) {
          sacrifice(s, p, i, unit.approvedData.retireDraw, false);
          draw(p);
        } else if (unit.approvedData?.bottom) {
          p.deck.unshift(fresh(unit));
          p.drop.push(...(unit.under ?? []));
          p.field[i] = null;
        }
      }
      break;
  }
}
