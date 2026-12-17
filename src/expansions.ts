import { recordReveal } from "./reveals";
import { info, type Card } from "./cards";
import { event, retire, type Effect, type Mode } from "./bt01";
import {
  place,
  ride,
  ready,
  shuffle,
  type Player,
  type Move,
  type State,
  type Seat,
  type Unit,
} from "./game";
import {lookBonus} from "./review-effects";
import { grant, power } from "./battle";
import { payments, faceUp } from "./abilities";
import { named, occupied, has } from "./expansion-power";
import { moon, genes, chains, thresholds } from "./expansion-skills";

// Only data crosses a save/replay boundary. Each selection resolves one
// physical card, then rechecks the next instruction against the live zones.
export type Sequence = {
  ops: string[];
  slot: number;
  card: Card;
  used: number[];
  ids?: string[];
  chosen?: string;
  zone?: "deck" | "soul" | "hand";
  label?: string;
};
const base = (c: Card) => ({ key: c.key, id: c.id });
const draw = (p: Player, n = 1) => {
  while (n-- && p.deck.length) p.hand.push(p.deck.pop()!);
};
const essence = (p: Player, n = 1) => {
  while (n-- && p.deck.length) p.soul.push(p.deck.pop()!);
};
const other = (id: Seat): Seat => (id === 0 ? 1 : 0);
function intoSoul(p: Player, i: number) {
  const u = p.field[i]!;
  p.soul.push(base(u));
  p.field[i] = null;
}
function run(s: State, id: Seat, c: Card, slot: number, ops: string) {
  const seq: Sequence = { card: base(c), slot, ops: ops.split(" "), used: [] };
  const e = { ...event(id, c.key, "option"), sequence: seq };
  s.steps.push(e);
}
const pickMode: Record<string, Mode> = {
  flip: "flip",
  counter: "counter",
  vent: "vent",
  discard: "discard",
  copy: "discard",
  discardGradeThree: "discard",
  bottom: "return",
  handSoul: "handSoul",
  summon: "handCall",
  enemy: "enemy",
  restEnemy: "freeze",
  freeze: "freeze",
  retire: "retire",
  sacrifice: "sacrifice",
  absorb: "material02",
  rest: "sacrifice",
  blade: "material02",
  dark: "material02",
  stand: "stand",
  give: "grant",
  perla: "grant",
  bounce: "bounce",
  circle: "circle",
  search: "library",
  fromSoul: "soulPick",
  order: "library",
  restore: "soulPick",
  peek: "peek",
  look: "look",
};
const labels: Record<string, string> = {
  option: "Use ability",
  rest: "Rest an Ally",
  restEnemy: "Rest a grade 0 enemy",
  absorb: "Move an Ally to Soul",
  copy: "Discard another copy",
  discardGradeThree: "Discard a grade 3",
  blade: "Move Blaster Blade to Soul",
  dark: "Move Blaster Dark to Soul",
  perla: "Choose Perla",
  order: "Put cards on bottom in order",
  restore: "Ride from Soul",
  fromSoul: "Choose from Soul",
  search: "Search deck",
  peek: "Inspect top card",
  look: "How many cards will you check?",
  summon: "Call from hand",
};
const parse = (op: string) => {
  const [, opt, name, count] = /^(\??)([a-zA-Z]+)(\d*)$/.exec(op)!;
  return { optional: !!opt, name, n: Number(count || 1) };
};
const available = (p: Player, key: number) => p.hand.some((c) => c.key === key);
function possible(p: Player, seq: Sequence) {
  const names = seq.ops.map(parse);
  return names.every(({ name, n }) => {
    switch (name) {
      case "flip":
        return faceUp(p).length >= n;
      case "vent":
        return p.soul.length >= n;
      case "copy":
        return available(p, seq.card.key);
      case "discard":
        return p.hand.length >= n;
      case "discardGradeThree":
        return p.hand.some((c) => info(c).grade === 3);
      case "retire":
        return (
          occupied(p).filter((i) => seq.card.key !== 6015 || i !== seq.slot)
            .length >= n
        );
      case "rest":
        return occupied(p).filter((i) => !p.field[i]!.rest).length >= n;
      default:
        return true;
    }
  });
}
function eligible(c: Card, seq: Sequence) {
  const k = seq.card.key,
    g = info(c).grade;
  const chain = chains.find((r) => r[0] === k || r[1] === k);
  if (chain) return c.key === (chain[0] === k ? chain[2] : chain[3]);
  if (moon[k]) return c.key === moon[k];
  if (genes[k]) return c.key === genes[k];
  switch (k) {
    case 3009:
      return c.key === 3022;
    case 3003:
    case 3015:
    case 3030:
      return info(c).name !== info(seq.card).name;
    case 4002:
      return g <= 1;
    case 4020:
    case 4042:
      return c.key === 4081 || c.key === 4082;
    case 5003:
      return g <= 2 && named(c, "Blaster");
    case 5016:
      return named(c, "Blaster");
    case 5031:
    case 5032:
      return c.key === 5001;
    case 5067:
      return c.key === 5004;
    case 5072:
      return c.key === 5005;
    case 6004:
      return [3027, 3028, 3044, 5008, 6013].includes(c.key);
    case 6005:
      return named(c, "Machining");
    case 7015:
      return c.key === 7002 || c.key === 7011;
    case 7034:
      return g === 3;
    case 5012:
    case 5028:
    case 5033:
    case 3033:
    case 3059:
      return c.key === k;
    default:
      return true;
  }
}
export function choices(s: State, e: Effect): Move[] {
  const seq = e.sequence!,
    { name, n } = parse(seq.ops[0]),
    p = s.players[e.seat],
    q = s.players[other(e.seat)],
    k = e.key;
  const indexes = (a: unknown[]) => a.map((_, i) => i);
  const own = occupied(p),
    enemy = occupied(q);
  const candidates = (): number[] => {
    switch (name) {
      case "flip":
      case "counter":
        return indexes(p.damage).filter(
          (i) => p.damage[i].up === (name === "flip"),
        );
      case "vent":
      case "restore":
        return indexes(p.soul);
      case "fromSoul":
        return indexes(p.soul).filter((i) => eligible(p.soul[i], seq));
      case "search":
      case "order":
        return indexes(p.deck)
          .filter(
            (i) =>
              (!seq.ids || seq.ids.includes(p.deck[i].id)) &&
              (name === "order" || eligible(p.deck[i], seq)),
          )
          .reverse();
      case "summon":
      case "discard":
      case "bottom":
      case "handSoul":
        return indexes(p.hand);
      case "copy":
        return indexes(p.hand).filter((i) => p.hand[i].key === k);
      case "discardGradeThree":
        return indexes(p.hand).filter((i) => info(p.hand[i]).grade === 3);
      case "absorb":
      case "retire":
        return own.filter((i) => ![6006, 6015].includes(k) || i !== seq.slot);
      case "rest":
        return own.filter((i) => !p.field[i]!.rest);
      case "blade":
      case "dark":
        return own.filter(
          (i) => p.field[i]!.key === (name === "blade" ? 2 : 4024),
        );
      case "bounce":
        return own.filter(
          (i) => ![7005, 7013].includes(k) || p.field[i]!.id !== seq.card.id,
        );
      case "stand":
        return own.filter(
          (i) =>
            (k !== 6031 || named(p.field[i], "Machining")) &&
            (k !== 5023 || seq.slot === 1 || info(p.field[i]!).grade <= 1),
        );
      case "perla":
        return [...own, 1].filter((i) => p.field[i]?.key === 7005);
      case "give":
        return [...own, 1].filter(
          (i) =>
            !seq.used.includes(i) &&
            (![5007, 7002].includes(k) || i !== 1) &&
            (![4013, 4030, 6009, 7019, 7026].includes(k) ||
              p.field[i]!.id !== seq.card.id),
        );
      case "enemy":
        return enemy.filter((i) => {
          const g = info(q.field[i]!).grade;
          return k === 3010
            ? g <= 2
            : [3026, 4005].includes(k)
              ? g <= 1
              : k === 4007
                ? g === 1
                : k === 4074
                  ? g === 0
                  : true;
        });
      case "freeze":
        return enemy;
      case "restEnemy":
        return enemy.filter((i) => info(q.field[i]!).grade === 0);
      case "circle":
        return [0, 2, 3, 4, 5].filter(
          (i) =>
            !seq.used.includes(i) &&
            (k !== 4002 || i % 3 === seq.slot % 3) &&
            (![7016, 7018].includes(k) || !p.field[i]),
        );
      case "look":
        return Array.from(
          { length: Math.min(n, p.deck.length) + 1 },
          (_, i) => i,
        );
      case "peek":
        return p.deck.length ? (k === 3040 ? [0] : [0, 1]) : [];
      case "option":
        return possible(p, seq) ? [1] : [];
      default:
        throw Error("Unknown choice " + name + n);
    }
  };
  const values =
    e.optional && !possible(p, seq) && ["flip", "vent", "rest"].includes(name)
      ? []
      : candidates();
  const moves: Move[] = values.map((value) => ({ kind: "pick", value }));
  if (e.optional || !moves.length) moves.push({ kind: "skip" });
  return moves;
}
export function bounce(s: State, id: Seat, i: number) {
  const p = s.players[id],
    u = p.field[i]!;
  p.hand.push(base(u));
  p.field[i] = null;
  p.drop.push(...(u.under ?? []));
  if ([7006, 7017].includes(u.key)) run(s, id, u, i, "?flip essence draw");
}
function stand(p: Player, i: number) {
  const u = p.field[i];
  if (!u || !u.rest) return;
  u.rest = false;
  if (i !== 1 && u.key === 4076) grant(u, 3, u, "Stand");
  if (i !== 1 && u.key === 5006) {
    const j = (i + 3) % 6;
    if (j !== 1) stand(p, j);
  }
}
function triggerRest(p: Player, i: number) {
  if (i !== 1 && p.field[1]?.key === 5073)
    grant(p.field[1], 1, p.field[1], "Ally Rest");
}
function execute(s: State, e: Effect, i?: number) {
  const seq = e.sequence!,
    p = s.players[e.seat],
    q = s.players[other(e.seat)],
    c = seq.card,
    k = c.key,
    slot = seq.slot;
  const u = p.field.find((v) => v?.id === c.id);
  const { name, n, optional } = parse(seq.ops.shift()!);
  const j = i!,
    a = s.attack;
  const repeat = () => {
    if (n > 1)
      seq.ops.unshift(
        (optional && ["give", "enemy", "search", "fromSoul"].includes(name)
          ? "?"
          : "") +
          name +
          (n - 1),
      );
  };
  const pickCard = (zone: "hand" | "deck" | "soul") => {
    const target = p[zone][j];
    seq.chosen = target.id;
    seq.zone = zone;
    if (name === "restore") {
      const old = p.field[1]!;
      p.soul.splice(j, 1);
      p.soul.push(base(old));
      p.field[1] = ready(target);
      p.history.push(target);
      return;
    }
    if (moon[k]) {
      p.deck.splice(j, 1);
      ride(s, p, target);
      s.resumeRide = true;
      return;
    }
    if (
      [
        3009, 4026, 4031, 4037, 4039, 4041, 4048, 4056, 4064, 4072, 4077, 5016,
        5031, 5032, 5067, 5072, 7015, 7034,
      ].includes(k)
    ) {
      p.hand.push(...p.deck.splice(j, 1));
      s.log.push("Revealed " + info(target).name + " for hand.");
      return;
    }
    repeat();
    seq.ops.unshift("circle");
  };
  switch (name) {
    case "option":
      break;
    case "flip":
      p.damage[j].up = false;
      repeat();
      break;
    case "counter":
      p.damage[j].up = true;
      if (k === 4080 && u) u.recycle = true;
      break;
    case "vent":
      p.drop.push(...p.soul.splice(j, 1));
      repeat();
      break;
    case "discard":
    case "copy":
    case "discardGradeThree":
      p.drop.push(...p.hand.splice(j, 1));
      repeat();
      break;
    case "bottom":
      p.deck.unshift(...p.hand.splice(j, 1));
      break;
    case "handSoul":
      p.soul.push(...p.hand.splice(j, 1));
      break;
    case "selfSoul":
      if (u) intoSoul(p, p.field.indexOf(u));
      else seq.ops = [];
      break;
    case "absorb":
    case "blade":
    case "dark":
      intoSoul(p, j);
      break;
    case "retire":
      retire(s, p, j);
      repeat();
      break;
    case "selfRetire":
      if (u) retire(s, p, p.field.indexOf(u));
      else seq.ops = [];
      break;
    case "rest":
      p.field[j]!.rest = true;
      triggerRest(p, j);
      repeat();
      break;
    case "bounce":
      bounce(s, e.seat, j);
      break;
    case "selfBounce":
      if (u) bounce(s, e.seat, p.field.indexOf(u));
      break;
    case "returnDeck":
      if (u) {
        p.deck.push(base(u));
        p.field[p.field.indexOf(u)] = null;
      } else seq.ops = [];
      break;
    case "stand":
      stand(p, j);
      break;
    case "standAll":
      p.field.forEach((_, i) => stand(p, i));
      break;
    case "standPersona":
      stand(p, 1);
      break;
    case "standColumn":
      stand(p, 1);
      stand(p, 4);
      p.field[1]!.singleDrive = true;
      break;
    case "give":
      grant(
        p.field[j]!,
        k === 7002
          ? 5
          : k === 4013
            ? 4
            : [4030, 6009, 7019, 7026].includes(k)
              ? 2
              : 3,
        c,
        "Skill",
      );
      seq.used.push(j);
      repeat();
      break;
    case "perla":
      p.field[j]!.pearl = (p.field[j]!.pearl ?? 0) + 1;
      break;
    case "enemy":
      if (k === 3001) {
        const old = q.field[1]!;
        q.soul.push(base(old));
        q.field[1] = ready(q.field[j]!);
        q.field[j] = null;
        q.restore = true;
      } else {
        retire(s, q, j);
        if (u && [4007, 4074].includes(k)) u.recycle = true;
        repeat();
      }
      break;
    case "freeze":
      q.field[j]!.frozen = true;
      break;
    case "restEnemy":
      if (!q.field[j]!.rest) triggerRest(q, j);
      q.field[j]!.rest = true;
      break;
    case "circle": {
      const zone = seq.zone!,
        list = p[zone],
        index = list.findIndex((x) => x.id === seq.chosen);
      if (index < 0) break;
      const chosen = list.splice(index, 1)[0];
      place(s, p, chosen, j);
      seq.used.push(j);
      const placed = p.field[j]!;
      if (zone === "soul" && placed.key === 6021)
        grant(placed, 3, placed, "Called from Soul");
      if (genes[k] || k === 6005) {
        placed.rest = true;
        if (k === 6005 && u) grant(u, info(chosen).power, c, "Machining call");
      }
      if ([5012, 5028, 5033].includes(k)) placed.bottomAtEnd = true;
      if (k === 5034) placed.handAtEnd = true;
      break;
    }
    case "fromSoul":
    case "restore":
      pickCard("soul");
      break;
    case "search":
      pickCard("deck");
      break;
    case "summon":
      pickCard("hand");
      break;
    case "peek":
      lookBonus(p);
      if (j) p.deck.unshift(p.deck.pop()!);
      break;
    case "order":
      seq.ids = seq.ids?.filter((id) => id !== p.deck[j].id);
      p.deck.unshift(...p.deck.splice(j, 1));
      if (seq.ids?.some((id) => p.deck.some((v) => v.id === id)))
        seq.ops.unshift("order");
      break;
    case "draw":
      draw(p, n);
      break;
    case "essence":
      essence(p, n);
      break;
    case "shuffle":
      s.seed = shuffle(p.deck, s.seed);
      break;
    case "look":
      if(j)lookBonus(p);
      seq.ids = p.deck.slice(p.deck.length - j).map((v) => v.id);
      break;
    case "top":
      if(n&&p.deck.length)lookBonus(p);
      seq.ids = p.deck.slice(-n).map((v) => v.id);
      break;
    case "power":
      if (u) grant(u, n, c, "Skill");
      break;
    case "critical":
      if (u) u.critical++;
      break;
    case "battle":
      if (a) a.attackBonus = (a.attackBonus ?? 0) + n;
      break;
    case "weaken":
      if (a) a.attackBonus = (a.attackBonus ?? 0) - 10;
      break;
    case "defend":
      if (a) {
        a.shield += 5;
        (a.shieldBonuses ??= {})[c.id] = 5;
      }
      break;
    case "release":
      if (u) u.released = true;
      break;
    case "sweep":
      for (const z of occupied(q)) {
        if (k === 4032) q.field[z]!.frozen = true;
        else if (k === 3013) {
          if (info(q.field[z]!).grade <= 1) intoSoul(q, z);
        } else retire(s, q, z);
      }
      break;
    case "opponent":
      e.seat = other(e.seat);
      break;
    case "column":
      for (const z of [slot % 3, (slot % 3) + 3]) {
        p.field[z]!.rest = true;
        triggerRest(p, z);
      }
      break;
    case "pigeon":
      if (a) {
        const z = p.soul.findIndex((x) => x.id === c.id);
        if (z >= 0) {
          a.guards.push(...p.soul.splice(z, 1));
          a.fixedGuards = (a.fixedGuards ?? 0) + 1;
          a.shield += info(c).guard;
        }
      }
      break;
    default:
      throw Error("Unknown action " + name);
  }
}
export function resolveExpansion(s: State, e: Effect, i?: number) {
  const seq = e.sequence!,
    name = parse(seq.ops[0]).name;
  if (i === undefined) {
    if (e.key === 6002) s.rideLocked = true;
    if (["search", "fromSoul", "order"].includes(name)) {
      seq.ops.shift();
    } else return;
  } else {
    s.log.push(info(seq.card).name + " · " + (seq.label ?? name));
    execute(s, e, i);
  }
  if (seq.ops.length) s.steps.unshift(e);
}
// Automatic operations run only at the head of the queue, including after
// a nested call. A declined cost drops the rest of its own chain.
export function flushExpansion(s: State, immediate?: Set<string>) {
  while (true) {
    const step = s.steps[0];
    if (step?.kind !== "effect" || !step.sequence) return;
    const seq = step.sequence;
    if (!seq.ops.length) {
      s.steps.shift();
      continue;
    }
    const { name, n, optional } = parse(seq.ops[0]);
    const mode = pickMode[name] ?? (name === "option" ? "option" : undefined);
    if (mode) {
      step.mode = mode;
      step.remaining = n;
      step.optional = optional;
      seq.label = labels[name];
      if (choices(s, step).some((m) => m.kind === "pick")) return;
      s.steps.shift();
      resolveExpansion(s, step);
      continue;
    }
    s.steps.shift();
    immediate?.add(seq.card.id);
    execute(s, step);
    if (seq.ops.length) s.steps.unshift(step);
  }
}

const actions: Record<number, [number, string]> = {
  3001: [5, "vent8 enemy"],
  3002: [1, "absorb opponent retire"],
  3006: [2, "draw2 handSoul"],
  3008: [0, "rest power3"],
  3009: [2, "power5 critical"],
  3013: [5, "vent8 sweep"],
  3018: [2, "power3 critical"],
  3021: [0, "vent3 release"],
  4001: [2, "retire3 power10 critical"],
  4021: [2, "power4"],
  4030: [0, "give"],
  4032: [5, "vent8 sweep"],
  4046: [0, "discard draw"],
  5034: [0, "?summon"],
  5047: [1, "power"],
  5048: [0, "discard draw"],
  5055: [0, "selfSoul ?give"],
  5062: [0, "selfSoul ?counter"],
  5065: [0, "selfSoul ?give"],
  5067: [1, "retire2 ?search shuffle"],
  5072: [1, "retire2 ?search shuffle"],
  5074: [1, "standSelf"],
  5077: [0, "selfSoul ?give"],
  5079: [0, "selfSoul ?option essence"],
  5082: [0, "selfSoul ?counter"],
  6004: [0, "vent3 release"],
  6006: [1, "absorb release"],
  6009: [0, "give"],
  6015: [0, "vent retire power3"],
  7014: [0, "selfSoul bounce"],
  7034: [1, "selfSoul look5 ?search shuffle"],
};
export function mainChoices(p: Player, q: Player, moves: Move[]) {
  p.hand.forEach((c, i) => {
    if (c.key === 3009)
      moves.push({
        kind: "skill",
        effect: "activate",
        slot: -1,
        target: i,
        payment: [],
      });
  });
  p.field.forEach((u, i) => {
    if (!u || u.key < 3000 || u.key > 7035) return;
    const k = u.key;
    if (
      !info(u).previousSkills.some(
        (x) =>
          x.timing === "ACT" &&
          (x.zone === "Field" || x.zone === (i === 1 ? "Persona" : "Ally")),
      )
    )
      return;
    const own = occupied(p),
      others = own.filter((j) => j !== i);
    if (k === 4006) {
      for (const payment of payments(faceUp(p), 2))
        moves.push({
          kind: "skill",
          effect: "activate",
          slot: i,
          target: -1,
          payment,
        });
      return;
    }
    if (!actions[k]) throw Error("Unknown ACT " + k);
    const [cost, ops] = actions[k];
    if (!possible(p, { card: u, slot: i, ops: ops.split(" "), used: [] }))
      return;
    if (
      (k === 3001 && !occupied(q).length) ||
      (k === 3002 && (!own.length || !occupied(q).length)) ||
      ([3006, 3018].includes(k) && p.soul.length < 6) ||
      (k === 3009 && !has(p, 3022)) ||
      ([3021, 6004, 6006].includes(k) && u.released) ||
      ([4030, 6009, 4046, 5048].includes(k) && u.rest) ||
      ([6006, 7014].includes(k) && !others.length) ||
      (k === 5074 && !u.rest)
    )
      return;
    for (const payment of payments(faceUp(p), cost))
      moves.push({
        kind: "skill",
        effect: "activate",
        slot: i,
        target: -1,
        payment,
      });
  });
}
export function activateExpansion(s: State, p: Player, c: Card, i: number) {
  const u = p.field[i],
    k = c.key;
  if (i === -1) {
    p.deck.push(
      ...p.hand.splice(
        p.hand.findIndex((v) => v.id === c.id),
        1,
      ),
    );
    run(s, s.active, c, i, "?search shuffle");
    return;
  }
  if (k === 4006) {
    u!.eclipse = (u!.eclipse ?? 0) + 1;
    return;
  }
  if (k === 5074) {
    stand(p, i);
    return;
  }
  if ([4030, 6009, 4046, 5048].includes(k)) {
    u!.rest = true;
    triggerRest(p, i);
  }
  if (k === 5034) {
    p.deck.unshift(base(c));
    p.field[i] = null;
  }
  run(s, s.active, c, i, actions[k][1]);
}
export function startRide(s: State) {
  const id = s.active,
    p = s.players[id],
    c = p.field[1]!,
    q = s.players[other(id)];
  delete s.rideLocked;
  if (q.field[1]?.key === 6002 && info(c).grade >= 3)
    run(s, id, q.field[1], 1, "?discard");
  if (moon[c.key]) run(s, id, c, 1, "top5 ?search order");
}
export function startMain(s: State) {
  const id = s.active,
    p = s.players[id],
    c = p.field[1]!;
  if ([3001, 4032, 5036].includes(c.key)) {
    essence(p);
    grant(c, 2, c, "Main");
  }
  if (c.key === 3013) run(s, id, c, 1, "essence peek");
  if (c.key === 5027) run(s, id, c, 1, "essence counter");
  if (c.key === 7001) run(s, id, c, 1, "essence draw bottom");
}
export function placement(s: State, i: number, prev?: Card) {
  const id = s.active,
    p = s.players[id],
    q = s.players[other(id)],
    c = p.field[i]!,
    k = c.key,
    v = i === 1;
  const act = (ops: string) => run(s, id, c, i, ops);
  if (prev) {
    const x = prev.key;
    const ridden = (ops: string) => run(s, id, prev, 1, ops);
    if ([3025, 3032, 6023].includes(x)) ridden("?option essence");
    if (x === 3064 && k === 3018) ridden("?option essence2");
    if (x === 6034) {
      grant(c, 5, prev, "Ride");
      c.critical++;
    }
    if (chains.some((r) => r[0] === x && r[1] === k)) ridden("?search shuffle");
    if (x === 7015 && k === 7024) ridden("look7 ?search shuffle");
    if (
      (x === 7011 && k === 7002 && has(p, 7024)) ||
      (x === 7024 && k === 7011 && has(p, 7015))
    )
      draw(p);
    if (
      [4082, 5016, 5026, 5034, 6020, 6033, 7014, 7034].includes(x) ||
      (x === 7015 && k !== 7024)
    )
      s.steps.push({ kind: "starter", id: prev.id });
    if (k === 6016 || k === 6026) c.backAttack = true;
  }
  if (!v && [3043, 3050, 3057].includes(p.field[1]!.key))
    run(s, id, p.field[1]!, 1, "?option essence");
  if (!v && chains.some((r) => r[1] === k))
    act("?discardGradeThree ?search shuffle");
  if ([3024, 3029, 6022, 7023].includes(k)) act("?option essence");
  if ([3010, 3026].includes(k) || (v && k === 4024)) act("?flip2 enemy");
  if ([4020, 4042].includes(k)) act("?discard ?search shuffle");
  if ([4022, 4033, 5035, 5045].includes(k) || (!v && k === 6014)) {
    const top = p.deck.at(-1);
    if (top) {
      recordReveal(s,id,c.key,top.key);
      s.log.push(info(c).name + " revealed " + info(top).name + ".");
      if (k === 6014) {
        p.deck.pop();
        if (info(top).grade === info(p.field[1]!).grade) ride(s, p, top);
        else p.drop.push(top);
      } else if (
        info(top).nation === info(c).nation &&
        (k < 5000 || [1, 2].includes(info(top).grade))
      ) {
        act("circle");
        const last = s.steps.at(-1)!;
        if (last.kind === "effect") {
          last.sequence!.chosen = top.id;
          last.sequence!.zone = "deck";
        }
      } else s.seed = shuffle(p.deck, s.seed);
    }
  }
  if ([5012, 5028, 5033].includes(k)) act("?flip ?search shuffle");
  if ([5064, 5066, 5070, 5081].includes(k)) act("?handSoul");
  if ([6029, 6030].includes(k) && p.soul.some((t) => named(t, "Machining")))
    grant(c, 3, c, "Machining");
  if (k === 3040) act("peek");
  if (k === 4002 || k === 5003) act("?flip2 ?search shuffle");
  if (k === 5019 && p.soul.length >= 6 && q.hand.length) {
    s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
    (q.hiddenBind ??= []).push(...q.hand.splice(s.seed % q.hand.length, 1));
  }
  if (k === 7022) {
    act("?option draw");
    run(s, other(id), c, i, "?option draw");
  }
  if (v) {
    switch (k) {
      case 3007:
        if (has(p, 3073, 3039)) act("?option essence2");
        break;
      case 3027:
        act("draw handSoul");
        break;
      case 5008:
        act("?flip2 fromSoul");
        break;
      case 6001:
        for (const j of occupied(p))
          if (named(p.field[j], "Raizer")) intoSoul(p, j);
        break;
      case 6004:
        act("fromSoul");
        break;
      case 6005:
        act("?fromSoul2");
        break;
      case 7003:
        for (const j of occupied(p)) bounce(s, id, j);
        break;
    }
  } else {
    switch (k) {
      case 4003:
        act("?flip discard draw2");
        break;
      case 4013:
        act("?flip2 give");
        break;
      case 5020:
        if (i % 3 !== 1 && p.field[(i + 3) % 6] && !p.field[(i + 3) % 6]!.rest)
          act("?option column draw");
        break;
      case 6031:
        act("stand");
        break;
      case 7004:
        act("perla");
        break;
      case 7019:
      case 7026:
        act("give");
        break;
      case 7035:
        act("?vent2 draw");
        break;
    }
  }
}
export function retired(s: State, p: Player, c: Card) {
  const id: Seat = s.players[0] === p ? 0 : 1;
  if ([3033, 3059].includes(c.key))
    run(s, id, c, -1, "?discard ?search shuffle");
  if (id === s.active) {
    for (const u of p.field)
      if (u && [3004, 3035, 3058].includes(u.key))
        grant(u, 1, u, "Ally retired");
  } else if (s.phase === "main") {
    const q = s.players[s.active];
    for (const i of occupied(q))
      if (q.field[i]?.key === 5040)
        grant(q.field[i]!, 5, q.field[i]!, "Enemy retired");
  }
}
export function declareAttack(s: State) {
  const id = s.active,
    p = s.players[id],
    q = s.players[other(id)],
    a = s.attack!,
    i = a.from,
    u = p.field[i]!,
    k = u.key,
    b = a.boost ? p.field[i + 3] : null,
    d = q.field[a.to]!;
  const act = (ops: string) => run(s, id, u, i, ops);
  triggerRest(p, i);
  if (b) triggerRest(p, i + 3);
  if (i === 1 && power(s, id, i) >= thresholds[k]) a.threshold = true;
  if ([3070, 3072].includes(k) && p.soul.length >= 6) act("draw bottom");
  if (i === 1) {
    if (
      k === 5002 &&
      [2, 4024].every((key) => occupied(p).some((z) => p.field[z]!.key === key))
    )
      act("?blade dark battle10");
    if (k === 5004) act("?flip3 copy power10 critical");
    if (k === 5007 && p.soul.length >= 6) act("?flip2 ?give2");
  } else if (k === 3080) grant(p.field[1]!, 2, u, "Attacking Ally");
  if (k === 6011) act("?discard battle5");
  if (k === 7008) act("?flip battle3");
  if (b) {
    if (b.key === 3038 && p.soul.length >= 6)
      run(s, id, b, i + 3, "draw bottom");
    if (
      (b.key === 5037 && named(u, "Blaster")) ||
      (b.key === 5039 && named(u, "Overlord"))
    )
      run(s, id, b, i + 3, "?vent battle6");
    if ([6020, 6033].includes(b.key)) b.recycle = true;
  }
  if (a.to === 1 && d.key === 5001)
    run(s, other(id), d, 1, "?flip copy weaken");
  if (!q.hand.length)
    for (const t of q.soul)
      if (t.key === 6025) run(s, other(id), t, 1, "?option pigeon");
}
export function onDrive(s: State) {
  if (s.phase !== "drive") return;
  const p = s.players[s.active],
    c = p.field[1]!,
    t = s.check!;
  if (info(c).nation !== info(t).nation) return;
  if (c.key === 4009) s.attack!.attackBonus = (s.attack!.attackBonus ?? 0) + 2;
  if (info(t).grade !== 3) return;
  for (const j of occupied(p))
    if ([3041, 3042].includes(p.field[j]!.key)) stand(p, j);
  if ([7016, 7018].includes(c.key)) run(s, s.active, c, 1, "?bounce ?summon");
}
export function onResult(s: State, hit: boolean) {
  const id = s.active,
    p = s.players[id],
    a = s.attack!,
    i = a.from,
    u = p.field[i]!,
    k = u.key,
    b = a.boost ? p.field[i + 3] : null,
    v = i === 1,
    h = a.to === 1;
  const act = (ops: string) => run(s, id, u, i, ops);
  if (!hit) {
    if (v && info(u).grade <= 2)
      for (const j of occupied(p))
        if (p.field[j]!.key === 6019)
          run(s, id, p.field[j]!, j, "?option selfRetire standPersona");
    return;
  }
  if (v)
    for (const j of occupied(p))
      if (p.field[j]!.key === 4015)
        run(s, id, p.field[j]!, j, "?rest4 standPersona");
  if (!v && [3003, 3015].includes(k)) act("?flip selfSoul fromSoul");
  if ([3051, 3071, 3076].includes(k)) act("?option essence");
  if ([4034, 5010, 5017].includes(k)) act("?flip2 draw");
  if (k === 4040) act("?vent3 draw");
  if (k === 5005 && v) act("?flip2 copy standPersona");
  if (k === 5027) act("?vent8 flip5 standAll");
  if (k === 5036) act("?vent8 flip5 sweep");
  if (k === 7009) act("?vent2 bounce");
  if (h) {
    for (const x of p.field)
      if (x?.key === 6035 && x !== u) grant(x, 3, x, "Another unit hit");
    if (v) {
      if (k === 4005) act("?flip2 retire2 ?enemy2");
      if (k === 4006 && u.eclipse) act("?enemy" + 2 * u.eclipse);
      if (k === 4008) act("?flip2 discard2 standColumn");
      if (k === 4012 && a.threshold) act("draw");
      if (k === 4016) act("freeze");
      if (k === 4019) act("counter");
      if (k === 4027 && a.threshold) act("stand");
      if (k === 5009) act("?flip copy look5 ?search2 shuffle");
      if (k === 7002) act("?flip2 copy ?give3");
    }
    if ([4025, 5056, 6012].includes(k)) act("counter");
    if ([4054, 4070, 5063].includes(k) || (!v && k === 5076)) act("give");
    if (!v && genes[k])
      act("?option returnDeck ?search" + (k === 5022 ? 2 : 1) + " shuffle");
    if (k === 5023) act("?flip2 stand");
    if (k === 5030 && !v) act("?option selfBounce");
    if ([5031, 5032].includes(k)) act("look5 ?search order");
    if (k === 7001) act("?vent8 flip5 ?search3 shuffle");
    if (k === 7005) {
      for (let t = 0; t < (u.pearl ?? 0); t++) act("essence draw");
      act("?vent bounce");
    }
  }
  if (b) {
    const boost = (ops: string) => run(s, id, b, i + 3, ops);
    if (b.key === 3030) boost("?flip selfSoul fromSoul");
    if ([3049, 3056, 3063].includes(b.key))
      boost("?option essence returnDeck shuffle");
    if ([5041, 7025].includes(b.key)) boost("?discard draw");
    if (b.key === 5016 && named(u, "Blaster"))
      boost("?option selfSoul ?search shuffle");
    if (h) {
      if ([4007, 4074].includes(b.key)) boost("?enemy");
      if (b.key === 4036) boost("?flip freeze");
      if (b.key === 4078 && v) boost("counter");
      if (b.key === 4080) boost("?counter");
      if (b.key === 7013) boost("?vent2 bounce");
    }
  }
}
export function beforePass(s: State, id: Seat) {
  for (const c of s.attack!.guards) {
    if (c.key === 4035) run(s, id, c, -1, "restEnemy");
    if (c.key === 6013) run(s, id, c, -1, "?flip defend");
  }
}
export function afterGuard(s: State, c: Card) {
  if ([5078, 5080].includes(c.key))
    run(s, other(s.active), c, -1, "?option essence2");
}
export function turnEnd(s: State, p: Player) {
  for (const j of occupied(p)) {
    const u = p.field[j]!;
    if (u.bottomAtEnd) {
      p.deck.unshift(base(u));
      p.field[j] = null;
    } else if (u.handAtEnd) bounce(s, s.active, j);
  }
  for (const player of s.players) {
    if (player.hiddenBind) {
      player.hand.push(...player.hiddenBind);
      delete player.hiddenBind;
    }
    if (player.restore) {
      delete player.restore;
      run(
        s,
        player === s.players[0] ? 0 : 1,
        { key: 3001, id: "temporary-ride" },
        1,
        "restore",
      );
    }
    for (const u of player.field)
      if (u) {
        delete u.eclipse;
        delete u.released;
        delete u.backAttack;
        delete u.pearl;
        delete u.singleDrive;
      }
  }
}
export function observeStand(p: Player, slot: number) {
  stand(p, slot);
}
