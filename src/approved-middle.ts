// BT03 and BT04 approved ACT/AUTO rules. Decisions carry only plain data.
// A queue entry owns the entire payment and continuation, including any
// ownership change. An optional first payment can be declined, later parts cannot.
import {
  cards,
  info,
  isOrder,
  skillsFor,
  skillUsageKey,
  type Card,
} from "./cards";
import { grant, offense, power } from "./battle";
import {
  place,
  ride,
  shuffle,
  other,
  type State,
  type Player,
  type Move,
  type Seat,
  type SkillMove,
  type Unit,
} from "./game";
import {
  pendingRescue,
  retire,
  returnToDeck,
  type Effect,
  type Mode,
} from "./bt01";
import { chains, moon } from "./expansion-skills";
import { recordReveal } from "./reveals";
import { approvedHook } from "./approved";
import { dinosaur, protectedAlly } from "./approved-passive";

const slots = [0, 2, 3, 4, 5];
const allies = (p: Player) => slots.filter((i) => p.field[i]);
const named = (c: Card, name: string) => info(c).name.includes(name);
const base = (c: Card): Card => ({ key: c.key, id: c.id });
const has = (p: Player, ...keys: number[]) =>
  keys.every((k) => p.soul.some((c) => c.key === k));
const up = (p: Player) => p.damage.filter((c) => c.up).length;
function draw(p: Player, n = 1) {
  while (n-- > 0 && p.deck.length) p.hand.push(p.deck.pop()!);
}
function essence(s: State, id: Seat, n = 1) {
  const p = s.players[id];
  while (n-- > 0 && p.deck.length) {
    const c = p.deck.pop()!;
    p.soul.push(c);
    approvedHook(s, "essence", id, -1, c);
  }
}
function toSoul(s: State, id: Seat, i: number) {
  const p = s.players[id],
    u = p.field[i]!;
  p.field[i] = null;
  p.soul.push(base(u));
  p.drop.push(...(u.under ?? []));
  approvedHook(s, "soul", id, i, u);
}
function stand(s: State, id: Seat, i: number) {
  const u = s.players[id].field[i];
  if (!u?.rest) return;
  u.rest = false;
  approvedHook(s, "stand", id, i, u);
}
function rest(s: State, id: Seat, i: number, freeze = false) {
  const u = s.players[id].field[i]!;
  if (freeze) u.frozen = true;
  if (u.rest) return;
  u.rest = true;
  approvedHook(s, "rest", id, i, u);
}
function sacrifice(s: State, p: Player, i: number, c: Card) {
  const flags = (p.approvedData ??= {});
  flags.retireSource = base(c);
  retire(s, p, i);
  delete flags.retireSource;
}
function boost(s: State, amount: number) {
  if (s.attack) s.attack.attackBonus = (s.attack.attackBonus ?? 0) + amount;
}
function critical(s: State) {
  const flags = (s.attack!.approvedData ??= {});
  flags.critical = (flags.critical ?? 0) + 1;
}
function reduceDrive(u: Unit) {
  if (u.extraDrive) delete u.extraDrive;
  else if (u.singleDrive || info(u).drive < 2) u.noDrive = true;
  else u.singleDrive = true;
}
// A printed name limit is shared by copies. Nemain's two abilities share one use.
function limit(c: Card, idx?: number, byName = false, personaSet = false) {
  if (idx === undefined) return;
  return skillUsageKey(
    c,
    skillsFor(info(c), true, true, personaSet)[idx],
    byName || undefined,
  );
}
function mark(p: Player, key?: string) {
  if (!key) return true;
  if (p.usedSkills?.includes(key)) return false;
  (p.usedSkills ??= []).push(key);
  return true;
}

const prompts: Record<string, [Mode, string]> = {
  flip: ["flip", "Flip"],
  vent: ["vent", "Vent"],
  counter: ["counter", "Counter Flip 1"],
  discard: ["discard", "Discard"],
  discardThree: ["discard", "Discard a grade 3"],
  bottomHand: ["return", "Choose a hand card for the bottom of your deck"],
  handSoul: ["handSoul", "Put a card from hand into Soul"],
  rest: ["retire", "Rest an Ally"],
  retire: ["retire", "Retire an Ally"],
  forceRetire: ["retire", "Retire one of your Allies"],
  allySoul: ["sacrifice", "Put an Ally into Soul"],
  enemy: ["enemy", "Retire an opposing Ally"],
  forceRide: ["enemy", "Choose an Ally to ride"],
  freeze: ["freeze", "Rest and prevent Stand"],
  restEnemy: ["freeze", "Rest an opposing Ally"],
  grant: ["grant", "Choose a unit to gain Power"],
  stand: ["stand", "Stand an Ally"],
  library: ["search02", "Search your deck"],
  recover: ["drop02", "Choose a grade 1 or lower unit in Drop"],
  shift: ["circle", "Move the booster to an open back row circle"],
  backStand: ["stand", "Stand a back row Ally"],
  soul: ["soulPick", "Choose from Soul"],
  callHand: ["handCall", "Choose from hand"],
  circle: ["circle", "Choose an Ally circle"],
  restore: ["soulPick", "Ride from your Soul"],
  top: ["option", "Choose from the top of your deck"],
  order: ["option", "Choose next card for the bottom"],
  peek: ["option", "Look at the top card"],
  path: ["option", "Choose an effect"],
  offer: ["option", "Use this ability"],
};
type Program = {
  owner: Seat;
  slot: number;
  ops: string[];
  op: string;
  label: string;
  limit?: string;
  chosen?: string;
  zone?: "deck" | "soul" | "hand";
  taken?: string[];
  column?: number;
  front?: number;
  booster?: string;
  pool?: string[];
  top?: string[];
  grade?: number;
  count?: number;
  calledKey?: number;
};
const data = (e: Effect) => e.approved as Program;
const costNames = new Set([
  "flip",
  "vent",
  "discard",
  "discardThree",
  "allySoul",
  "retire",
  "rest",
  "path",
  "offer",
]);
function begin(
  s: State,
  id: Seat,
  c: Card,
  slot: number,
  program: string,
  idx?: number,
  byName = false,
) {
  const token = limit(c, idx, byName, s.players[id].personaSet);
  if (token && s.players[id].usedSkills?.includes(token)) return;
  const d: Program = {
    op: "",
    label: "",
    owner: id,
    slot,
    ops: program.split(" "),
    limit: token,
  };
  d.front = s.attack?.approvedData?.beforeBoost;
  if (s.attack?.boost) d.booster = s.players[id].field[s.attack.from + 3]?.id;
  if (s.players[id].personaSet && s.attack) {
    if (c.key === 3004) d.column = s.attack.approvedData?.gigarexSlot;
    if (c.key === 4020 || c.key === 4008)
      d.booster = s.attack.approvedData?.middleBooster;
  }
  run(
    s,
    {
      kind: "effect",
      seat: id,
      key: c.key,
      source: base(c),
      optional: false,
      remaining: 1,
      mode: "option",
      approved: d,
    },
    false,
  );
}
const fieldUnit = (p: Player, c: Card) => p.field.find((u) => u?.id === c.id);
const canRetire = (q: Player, i: number) =>
  q.field[i]!.key !== 6011 || q.hand.length < 4;
const opposing = (q: Player) =>
  allies(q).filter(
    (i) => canRetire(q, i) && (!q.personaSet || !protectedAlly(q, i)),
  );
function selectable(c: Card, key: number) {
  if (isOrder(c)) return false;
  const chain = chains.find((r) => r[0] === key || r[1] === key);
  if (chain) return c.key === (chain[0] === key ? chain[2] : chain[3]);
  switch (key) {
    case 3009:
      return c.key === 3022;
    case 3033:
    case 3059:
      return c.key === key;
    case 4002:
      return info(c).grade <= 1;
    case 4003:
      return c.key !== 4003 && info(c).power === 5;
    case 4006:
      return (
        named(c, "Amber Dragon") ||
        skillsFor(info(c), true, true, true).some((skill) =>
          skill.text.includes("Amber Dragon"),
        )
      );
    case 4009:
      return info(c).power === 9;
    case 4020:
    case 4042:
      return c.key === 4081 || c.key === 4082;
    case 3024:
      return info(c).grade === 3;
    case 4019:
      return named(c, "Blau");
    case 4033:
      return true;
    default:
      return c.key === moon[key];
  }
}
function soulTarget(c: Card, key: number) {
  if (isOrder(c)) return false;
  switch (key) {
    case 3003:
      return info(c).grade !== 3;
    case 3009:
      return c.key === 3022;
    case 3015:
      return c.key !== key;
    case 3030:
      return info(c).grade !== 1;
    case 3032:
      return true;
    default:
      return false;
  }
}
function branches(p: Player, k: number): Record<number, string> {
  const paths: Record<number, string> = {};
  switch (k) {
    case 3009:
      paths[1] = "Flip 1 · Call up to two Werwolf Sieger";
      if (up(p) >= 2)
        paths[2] = "Flip 2 · Power +5,000 and conditional Critical";
      break;
    case 4004:
      return { 1: "Critical +1", 2: "Drive +1 instead" };
    case 3025:
      return { 1: "Draw a card", 2: "Essence 2" };
    case 3032:
      return p.hand.length
        ? { 1: "Call from Soul", 2: "Hand to Soul, draw one" }
        : { 1: "Call from Soul" };
    case 4002:
      if (p.hand.some((c) => selectable(c, k)))
        paths[1] = "Flip 1 · Call from hand and draw";
      if (up(p) >= 2) paths[2] = "Flip 2 · Call from deck";
      break;
    case 4024:
      if (p.soul.length) paths[1] = "Flip 1 & Vent 1";
      if (up(p) >= 2) paths[2] = "Flip 2";
      break;
    case 3010:
    case 4006:
      if (k === 4006 || p.soul.length >= 6)
        paths[1] = k === 4006 ? "Flip 1 · Retire one" : "Flip 1";
      if (up(p) >= 2) paths[2] = k === 4006 ? "Flip 2 · Retire two" : "Flip 2";
      break;
  }
  return up(p) ? paths : {};
}
const offset = (p: Player, i: number) => p.deck.at(-1 - i)!;
// Stable order for searches. The first physical copy is the one without a copy token.
function matches(p: Player, k: number) {
  return p.deck
    .filter((c) => selectable(c, k))
    .sort(
      (a, b) => a.key - b.key || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1),
    );
}
function recoverable(p: Player) {
  return p.drop.filter((c) => !isOrder(c) && info(c).grade <= 1);
}
export function choices(s: State, e: Effect): Move[] {
  const d = data(e),
    p = s.players[e.seat],
    q = s.players[other(e.seat)],
    k = e.key;
  const moves: Move[] = [];
  const pick = (value: number, copy?: string) =>
    moves.push({ kind: "pick", value, ...(copy ? { copy } : {}) });
  const active = d.limit && s.players[d.owner].usedSkills?.includes(d.limit);
  if (active) return [{ kind: "skip" }];
  const source = fieldUnit(p, e.source!);
  switch (d.op) {
    case "path":
      Object.keys(branches(p, k)).forEach((v) => pick(Number(v)));
      break;
    case "offer":
      pick(1);
      break;
    case "flip":
      if (up(p) < e.remaining) break;
      if (
        e.optional &&
        ((k === 4008 && p.hand.length < 2) ||
          (k === 3008 && p.hand.length < (p.personaSet ? 1 : 2)) ||
          (k === 4003 && !p.hand.length) ||
          (k === 4005 && !allies(p).length) ||
          (k === 3003 && d.ops.includes("vent") && !p.soul.length))
      )
        break;
      p.damage.forEach((x, i) => {
        if (x.up) pick(i);
      });
      break;
    case "counter":
      p.damage.forEach((x, i) => {
        if (!x.up) pick(i);
      });
      break;
    case "vent":
      if (p.soul.length >= e.remaining) p.soul.forEach((_, i) => pick(i));
      break;
    case "discard":
    case "discardThree":
    case "handSoul":
    case "bottomHand":
    case "callHand":
      if (p.hand.length >= e.remaining)
        p.hand.forEach((x, i) => {
          if (d.op === "discardThree" && info(x).grade !== 3) return;
          if (d.op === "callHand" && !selectable(x, k)) return;
          pick(i);
        });
      break;
    case "rest":
    case "retire":
    case "forceRetire":
    case "allySoul":
    case "backStand":
    case "stand": {
      const eligible = allies(p).filter((i) => {
        const u = p.field[i]!;
        if (d.op === "retire" && source === u) return false;
        // The defender chooses, but the retirement is still an opponent effect.
        if (d.op === "forceRetire" && p.personaSet) return canRetire(p, i);
        if (d.op === "backStand") return i >= 3;
        if (d.op === "rest") return !u.rest && (k !== 4027 || i >= 3);
        return true;
      });
      if (d.op === "forceRetire" || eligible.length >= e.remaining)
        eligible.forEach((i) => pick(i));
      break;
    }
    case "enemy":
    case "forceRide":
    case "freeze":
    case "restEnemy":
      for (const i of allies(q)) {
        const u = q.field[i]!;
        if (d.op === "enemy" && k !== 3013 && !canRetire(q, i)) continue;
        if (q.personaSet && protectedAlly(q, i)) continue;
        if (d.taken?.includes(u.id)) continue;
        if (k === 3013 && info(u).grade !== d.grade) continue;
        if (k === 4032 && !u.rest) continue;
        if (k === 4005 && d.op === "enemy" && !d.pool?.includes(u.id)) continue;
        if ((k === 3019 || k === 4067) && i < 3) continue;
        if ([3026, 4007, 4074].includes(k) && info(u).grade > 1) continue;
        if (k === 4033 && i % 3 !== d.column) continue;
        pick(i);
      }
      break;
    case "grant":
      p.field.forEach((u, i) => {
        if (
          !u ||
          (k === 4030 && u === source) ||
          (k === 4052 && !named(u, "Blaster")) ||
          (k === 4073 && !named(u, "Amber Dragon"))
        )
          return;
        pick(i);
      });
      break;
    case "recover":
    case "library": {
      const seen = new Set<number>();
      if (k === 3004 && (d.column === undefined || p.field[d.column])) break;
      if (k === 4020 && p.personaSet && allies(p).length === 5) break;
      for (const x of d.op === "recover" ? recoverable(p) : matches(p, k)) {
        if (k === 4020 && x.key === d.calledKey) continue;
        pick(x.key, seen.has(x.key) ? x.id : undefined);
        seen.add(x.key);
      }
      break;
    }
    case "soul":
    case "restore":
      if (k === 3009 && allies(p).length === 5) break;
      p.soul.forEach((x, i) => {
        if (
          d.op === "restore" ||
          (k === 3003 && d.slot === 1
            ? [3003, 5081, 6021, 6022].includes(x.key)
            : k === 3032
              ? x.id === e.source!.id
              : soulTarget(x, k))
        )
          pick(i);
      });
      break;
    case "shift":
      if (p.field.some((x) => !!x && x.id === d.booster))
        for (const i of [3, 4, 5]) if (!p.field[i]) pick(i);
      break;
    case "circle":
      for (const i of slots)
        if (
          (k !== 4002 || i % 3 === d.slot % 3) &&
          (!(k === 4003 || (p.personaSet && [3009, 4020].includes(k))) ||
            !p.field[i])
        )
          pick(i);
      break;
    case "top":
    case "order":
      (d.pool ?? []).forEach((id) => {
        const i = p.deck.findIndex((x) => x.id === id);
        if (i < 0) return;
        if (
          d.op === "top" &&
          ![3006, 3013, 3029, 3071].includes(k) &&
          !selectable(p.deck[i], k)
        )
          return;
        pick(p.deck.length - 1 - i);
      });
      break;
    case "peek":
      if (p.deck.length) {
        pick(0);
        pick(1);
      }
      break;
  }
  if (e.optional || !moves.length) moves.push({ kind: "skip" });
  return moves;
}
export function label(e: Effect, value: number, p: Player): string | undefined {
  switch (data(e).op) {
    case "path":
      return branches(p, e.key)[value];
    case "offer":
      if (e.key === 4008) return "Return the booster to your hand";
      return e.key === 4065 ? "Put this unit into Soul" : "Essence 1";
    case "recover":
    case "library":
      return cards[value]?.name;
    case "soul":
    case "restore":
      return p.soul[value] && info(p.soul[value]).name;
    case "top":
    case "order":
      return offset(p, value) && info(offset(p, value)).name;
    case "peek":
      return (
        (value ? (e.key === 4051 ? "Drop" : "Bottom") : "Top") +
        " · " +
        info(offset(p, 0)).name
      );
    case "discard":
    case "discardThree":
    case "handSoul":
    case "bottomHand":
    case "callHand":
      return p.hand[value] && info(p.hand[value]).name;
    case "retire":
    case "rest":
    case "allySoul":
    case "forceRetire":
    case "grant":
    case "backStand":
    case "stand":
      return p.field[value] ? info(p.field[value]!).name : undefined;
  }
}

function log(s: State, e: Effect, msg: string) {
  s.log.push(info(e.source!).name + " · " + msg);
}
function moveToHand(s: State, e: Effect, i: number) {
  const p = s.players[e.seat],
    c = p.deck.splice(i, 1)[0];
  recordReveal(s, e.seat, e.key, c.key);
  log(s, e, "Revealed " + info(c).name + ".");
  p.hand.push(c);
}
function shuffled(s: State, p: Player) {
  s.seed = shuffle(p.deck, s.seed);
}
function run(s: State, e: Effect, continuation: boolean) {
  const d = data(e),
    id = d.owner,
    p = s.players[id],
    q = s.players[other(id)],
    c = e.source!,
    k = e.key;
  while (d.ops.length) {
    const raw = d.ops.shift()!,
      [name, n] = raw.replace(/^\?/, "").split(":"),
      amount = n ? Number(n) : 1;
    const u = fieldUnit(p, c);
    d.op = name;
    if (prompts[name]) {
      e.seat = name === "forceRetire" || name === "restore" ? other(id) : id;
      [e.mode, d.label] = prompts[name];
      e.remaining = amount;
      e.optional = raw.startsWith("?");
      if (name === "peek" && p.deck.length && !(p.personaSet && k === 3013))
        approvedHook(s, "look", id, d.slot, c);
      if (name === "path" && ![3025, 3032, 4004].includes(k) && !up(p)) return;
      if (name === "recover")
        d.label =
          k === 3004
            ? "Call a grade 1 or lower unit as Rest"
            : "Return a grade 1 or lower unit to hand";
      if (name === "top" && k === 3013)
        d.label = d.count ? "Keep on top" : "Add to your hand";
      if (name === "enemy" && k === 3013)
        d.label = "Put a grade " + d.grade + " Ally into the opponent’s Soul";
      if (name === "freeze" && k === 4032)
        d.label = "Choose a Rested Ally to prevent Stand";
      if (name === "library" && p.personaSet && k === 4020)
        d.label = d.calledKey
          ? "Call the other hound"
          : "Call Snogal or Brugal";
      if (name === "top" && k === 3006)
        d.label = "Choose next card for the top";
      if (name === "forceRetire" && !allies(q).length) continue;
      if (name === "enemy" && k === 4005)
        d.pool = s.attack?.approvedData?.giraffa;
      if (!choices(s, e).some((m) => m.kind === "pick")) {
        if (d.limit && p.usedSkills?.includes(d.limit)) return;
        if (e.optional && costNames.has(name)) return;
        if (name === "library" && chains.some((r) => r[0] === k)) draw(p);
        if (name === "library" && k === 3033 && p.personaSet)
          d.ops.push("?recover");
        if (name === "top" && k === 3006) d.ops.unshift("reorder");
        continue;
      }
      if (continuation) s.steps.unshift(e);
      else s.steps.push(e);
      return;
    }
    switch (name) {
      case "reveal": {
        const top = p.deck.at(-1);
        if (!top) return;
        d.grade = info(top).grade;
        recordReveal(s, id, k, top.key);
        log(s, e, "Revealed " + info(top).name + ".");
        break;
      }
      case "exchange":
        draw(p, d.count ?? 0);
        if (d.count === 2 && u) grant(u, 3, c, "Two cards into Soul");
        break;
      case "replenish":
        if ((d.count ?? 0) < 3) draw(p);
        break;
      case "retireThis":
        if (!u) return;
        sacrifice(s, p, p.field.indexOf(u), c);
        break;
      case "restThis":
        if (!u) return;
        rest(s, id, p.field.indexOf(u));
        break;
      case "topCall":
        d.zone = "deck";
        d.chosen = p.deck.at(-1)!.id;
        break;
      case "draw":
        draw(p, amount);
        break;
      case "selfSoul":
        if (!u) return;
        toSoul(s, id, p.field.indexOf(u));
        break;
      case "takeSoul":
        d.zone = "soul";
        d.chosen = c.id;
        d.ops.unshift("circle");
        break;
      case "soulPeek":
        if (has(p, 3039, 3073, 3007)) d.ops.unshift("look:5", "top:2", "order");
        break;
      case "look":
        d.pool = p.deck
          .slice(-amount)
          .reverse()
          .map((x) => x.id);
        if (d.pool.length) approvedHook(s, "look", id, d.slot, c);
        break;
      case "reorder":
        for (const key of (d.top ?? []).reverse()) {
          const i = p.deck.findIndex((x) => x.id === key);
          if (i >= 0) p.deck.push(...p.deck.splice(i, 1));
        }
        break;
      case "shuffle":
        shuffled(s, p);
        break;
      case "personal":
        if (u) grant(u, amount, c, "Skill");
        break;
      case "critical":
        if (u) u.critical++;
        break;
      case "galahad":
        if (u && has(p, 3037, 3067, 3064)) u.extraDrive = true;
        break;
      case "rose":
        for (const x of p.field)
          if (x && (x === u || x.key === 3022))
            grant(x, 5, c, "Werwolf Sieger");
        if (u && has(p, 3022)) u.critical++;
        break;
      case "persona":
        grant(p.field[1]!, amount, c, "Skill");
        break;
      case "drive":
        if (u) u.extraDrive = true;
        break;
      case "moreDrive":
        if (s.attack) s.attack.drive++;
        break;
      case "guardLock":
        if (s.attack) (s.attack.approvedData ??= {}).blockG2 = true;
        break;
      case "gusion":
        if (u && p.approvedData?.ownRetired) u.critical++;
        break;
      case "amon":
        if (p.personaSet && (d.grade ?? 0) >= 2) essence(s, id);
        if (u && p.soul.length >= 10) u.critical++;
        break;
      case "phantom":
        if (p.personaSet) d.ops.unshift("replenish");
        d.ops.unshift(has(p, 4024) ? "forceRetire:3" : "forceRetire:2");
        break;
      case "front":
        for (const i of k === 3004 ? [0, 1, 2] : [0, 2])
          if (p.field[i]) grant(p.field[i]!, amount, c, "Front row");
        break;
      case "restand":
        if (!u && k !== 4015) return;
        if (
          k === 3008 &&
          p.personaSet &&
          u &&
          allies(p).filter((i) => p.field[i]!.rest).length === 5
        )
          grant(u, 5, c, "Five Rested Allies");
        stand(s, id, 1);
        reduceDrive(p.field[1]!);
        if (k === 4008 && d.booster && p.field[4]?.id === d.booster) {
          stand(s, id, 4);
          if (has(p, 4019)) grant(p.field[4]!, 5, c, "Blaukluger");
        }
        break;
      case "blast":
        boost(s, amount);
        break;
      case "platinum":
        boost(s, 5);
        critical(s);
        break;
      case "essence":
        essence(s, id, amount);
        break;
      case "sweep":
        for (const i of allies(q))
          if (info(q.field[i]!).grade <= 1) toSoul(s, other(id), i);
        break;
      case "freezeAll":
        for (const i of allies(q)) rest(s, other(id), i, true);
        break;
      case "restOthers":
        for (const i of allies(q))
          if (!d.taken?.includes(q.field[i]!.id)) rest(s, other(id), i);
        if (u && d.taken?.length)
          grant(u, 3 * d.taken.length, c, "Rested Allies chosen");
        break;
      case "returnBooster":
      case "bounce":
        {
          const target =
            name === "bounce"
              ? u
              : p.field.find((x) => !!x && x.id === d.booster);
          if (!target) break;
          const i = p.field.indexOf(target);
          p.hand.push(base(target));
          p.drop.push(...(target.under ?? []));
          p.field[i] = null;
          approvedHook(s, "bounce", id, i, target);
        }
        break;
      case "recycle":
        if (u) {
          returnToDeck(p, p.field.indexOf(u));
          shuffled(s, p);
        }
        break;
      default:
        throw Error("Unknown BT03/04 instruction " + name);
    }
  }
}
function chooseCall(e: Effect, zone: Program["zone"], c: Card) {
  const d = data(e);
  d.chosen = c.id;
  d.zone = zone;
  d.ops.unshift("circle");
}
function call(s: State, e: Effect, i: number) {
  const d = data(e),
    id = d.owner,
    p = s.players[id],
    zone = d.zone!,
    source = e.source!,
    k = e.key;
  const index = p[zone].findIndex((x) => x.id === d.chosen);
  if (index < 0) return;
  const [c] = p[zone].splice(index, 1);
  place(s, p, c, i, zone);
  const unit = p.field[i]!;
  if (p.personaSet && (k === 3009 || k === 4020)) {
    if (!d.calledKey) d.ops.unshift(k === 3009 ? "?soul" : "?library");
    d.calledKey = c.key;
    return;
  }
  if (k === 4009) unit.retireAtEnd = true;
  if (k === 4033) {
    unit.rest = true;
    d.column = i % 3;
    d.ops.push("restEnemy");
  }
  const amount =
    [3003, 3033, 4022].includes(k) && (k !== 3003 || d.slot === 1)
      ? 5
      : [3015, 3059, 4020, 4042].includes(k)
        ? 3
        : 0;
  if (amount) grant(unit, amount, source, "Call");
}
function chooseTop(s: State, e: Effect, i: number) {
  const d = data(e),
    id = d.owner,
    p = s.players[id],
    k = e.key,
    c = offset(p, i),
    index = p.deck.length - 1 - i;
  d.pool = d.pool!.filter((x) => x !== c.id);
  if (d.op === "order") {
    p.deck.unshift(...p.deck.splice(index, 1));
    if (d.pool.length) d.ops.unshift("order");
    return;
  }
  if (k === 3013) {
    if (!d.count) {
      p.hand.push(...p.deck.splice(index, 1));
      d.count = 1;
    } else {
      d.top = [c.id];
      d.ops.push("reorder");
    }
  } else if (k === 3006) {
    (d.top ??= []).push(c.id);
    if (e.remaining === 1) d.ops.push("reorder");
  } else if (k === 3029 || k === 3071) {
    p.soul.push(...p.deck.splice(index, 1));
    approvedHook(s, "soul", id, d.slot, c);
    if (k === 3029 && d.pool.length) p.deck.unshift(p.deck.pop()!);
  } else if (k === 4033) chooseCall(e, "deck", c);
  else if (moon[k]) {
    p.deck.splice(index, 1);
    s.rideLocked = true;
    ride(s, p, c);
  } else moveToHand(s, e, index);
}
function pickBranch(e: Effect, v: number) {
  const d = data(e);
  switch (e.key) {
    case 3009:
      if (v === 1) d.ops.unshift("flip", "?soul");
      else d.ops.unshift("flip:2", "rose");
      break;
    case 3025:
      d.ops.unshift(v === 1 ? "draw" : "essence:2");
      break;
    case 3032:
      if (v === 1) d.ops.unshift("takeSoul");
      else d.ops.unshift("handSoul", "draw");
      break;
    case 4002:
      if (v === 1) d.ops.unshift("flip", "callHand", "draw");
      else d.ops.unshift("flip:2", "?library", "shuffle");
      break;
    case 4024:
      if (v === 1) d.ops.unshift("flip", "vent", "enemy");
      else d.ops.unshift("flip:2", "enemy");
      break;
    case 3010:
      d.ops.unshift("flip:" + v, "enemy");
      break;
    case 4006:
      d.ops.unshift("flip:" + v, "enemy:" + v);
      break;
  }
}
export function resolve(s: State, e: Effect, value?: number, copy?: string) {
  const d = data(e),
    id = e.seat,
    p = s.players[id],
    q = s.players[other(id)],
    k = e.key,
    c = e.source!,
    u = fieldUnit(p, c);
  if (value === undefined) {
    if (d.limit && p.usedSkills?.includes(d.limit)) return;
    if (costNames.has(d.op)) return;
    if (d.op === "library" && chains.some((r) => r[0] === k)) draw(p);
    return run(s, e, true);
  }
  if (!mark(s.players[d.owner], d.limit)) return;
  delete d.limit;
  const i = value;
  switch (d.op) {
    case "path":
      if (k === 4004) {
        if (i === 1) critical(s);
        else s.attack!.drive++;
      } else pickBranch(e, i);
      break;
    case "offer":
      break;
    case "flip":
    case "counter":
      p.damage[i].up = d.op === "counter";
      log(s, e, d.op === "flip" ? "Flip 1." : "Counter Flip 1.");
      break;
    case "vent":
      p.drop.push(...p.soul.splice(i, 1));
      log(s, e, "Vent 1.");
      break;
    case "discard":
    case "discardThree": {
      const [x] = p.hand.splice(i, 1);
      p.drop.push(x);
      log(s, e, "Discarded one card.");
      approvedHook(s, "discard", id, -1, x, c);
      if (k === 4046 && named(x, "Blaster")) d.ops.unshift("grant");
      break;
    }
    case "handSoul": {
      const [x] = p.hand.splice(i, 1);
      p.soul.push(x);
      approvedHook(s, "soul", id, d.slot, x);
      if (k === 3018 || (k === 3006 && e.optional))
        d.count = (d.count ?? 0) + 1;
      if (k === 3018 && d.count === 1) d.ops.unshift("?handSoul");
      break;
    }
    case "bottomHand":
      p.deck.unshift(...p.hand.splice(i, 1));
      break;
    case "rest":
      rest(s, id, i);
      if (p.personaSet && u && [3008, 3020, 4027].includes(k)) {
        const amount =
          k === 3008 ? 3 : k === 3020 ? 5 : info(p.field[i]!).power;
        grant(u, amount, c, "Ally Rested");
        if (k === 3020 && d.column === i % 3) grant(u, 3, c, "Same column");
        d.column = i % 3;
      }
      break;
    case "retire":
      if (k === 3004 && p.personaSet && s.attack)
        (s.attack.approvedData ??= {}).gigarexSlot = i;
      sacrifice(s, p, i, c);
      break;
    case "forceRetire": {
      const target = p.field[i]!;
      retire(s, p, i);
      const pending = pendingRescue(s, target.id);
      if (pending) {
        pending.afterRescue = e;
        return;
      }
      if (k === 4001 && p.personaSet) d.count = (d.count ?? 0) + 1;
      break;
    }
    case "allySoul":
      if (k === 3002 && p.personaSet) d.grade = info(p.field[i]!).grade;
      toSoul(s, id, i);
      break;
    case "enemy":
      if (k === 3013) {
        toSoul(s, other(id), i);
        if (u) grant(u, 5, c, "Opposing Ally into Soul");
        break;
      }
      {
        const target = q.field[i]!;
        retire(s, q, i);
        const pending = pendingRescue(s, target.id);
        if (pending) {
          pending.afterRescue = e;
          return;
        }
      }
      if (p.personaSet && k === 4005 && has(p, 4016)) d.ops.unshift("counter");
      if ((k === 4007 || k === 4074) && u) u.recycle = true;
      break;
    case "forceRide": {
      const x = q.field[i]!;
      q.field[i] = null;
      q.drop.push(...(x.under ?? []));
      ride(s, q, base(x));
      if (p.personaSet && u && info(x).grade <= 1) u.critical++;
      (p.approvedData ??= {}).restorePersona = base(c);
      break;
    }
    case "restore":
      ride(s, p, p.soul.splice(i, 1)[0]);
      break;
    case "freeze":
    case "restEnemy": {
      const x = q.field[i]!;
      (d.taken ??= []).push(x.id);
      if (k === 4005 && s.attack)
        (s.attack.approvedData ??= {}).giraffa = d.taken;
      rest(s, other(id), i, d.op === "freeze");
      break;
    }
    case "grant": {
      const target = p.field[i]!;
      const amount =
        k === 4054 || k === 4030
          ? named(target, "Enigman")
            ? 5
            : 3
          : k === 4070 && !q.approvedData?.retired
            ? 3
            : 5;
      grant(target, amount, c, "Skill");
      break;
    }
    case "backStand":
      stand(s, id, i);
      break;
    case "stand":
      stand(s, id, i);
      if (k === 4027 && d.front! >= 17) grant(p.field[i]!, 5, c, "Stand");
      break;
    case "recover": {
      const selected = recoverable(p).find(
        (x) => x.key === i && (!copy || x.id === copy),
      );
      if (!selected) throw Error("Stale Drop choice");
      const [x] = p.drop.splice(p.drop.indexOf(selected), 1);
      if (k === 3004) {
        place(s, p, x, d.column!, "drop");
        p.field[d.column!]!.rest = true;
      } else p.hand.push(x);
      break;
    }
    case "shift": {
      const old = p.field.findIndex((x) => !!x && x.id === d.booster);
      if (old < 3 || p.field[i]) return;
      const booster = p.field[old]!;
      p.field[old] = null;
      p.field[i] = booster;
      stand(s, id, i);
      grant(booster, 5, c, "Moved booster");
      if (
        [4081, 4082].every((key) =>
          allies(p).some((j) => p.field[j]!.key === key),
        )
      )
        d.ops.unshift("counter");
      break;
    }
    case "library": {
      const selected = matches(p, k).find(
        (x) => x.key === i && (!copy || x.id === copy),
      );
      if (!selected) throw Error("Stale BT03/04 choice");
      const index = p.deck.indexOf(selected);
      if (k === 3009 && p.personaSet) {
        recordReveal(s, id, k, selected.key);
        log(s, e, "Revealed " + info(selected).name + ".");
        p.soul.push(...p.deck.splice(index, 1));
        approvedHook(s, "soul", id, d.slot, selected);
      } else if (k === 3009 || chains.some((r) => r[0] === k || r[1] === k))
        moveToHand(s, e, index);
      else chooseCall(e, "deck", p.deck[index]);
      break;
    }
    case "soul":
      chooseCall(e, "soul", p.soul[i]);
      break;
    case "callHand":
      chooseCall(e, "hand", p.hand[i]);
      break;
    case "circle":
      call(s, e, i);
      break;
    case "order":
    case "top":
      chooseTop(s, e, i);
      break;
    case "peek":
      if (i === 1) {
        const top = p.deck.pop()!;
        if (k === 4051) p.drop.push(top);
        else p.deck.unshift(top);
      }
      break;
    default:
      throw Error("Unknown BT03/04 decision " + d.op);
  }
  finishChoice(s, e);
}
export function afterRescue(s: State, e: Effect, retired: boolean) {
  const d = data(e);
  if (retired && e.key === 4001) d.count = (d.count ?? 0) + 1;
  if (retired && e.key === 4005 && has(s.players[d.owner], 4016))
    d.ops.unshift("counter");
  finishChoice(s, e);
}
function finishChoice(s: State, e: Effect) {
  const d = data(e),
    k = e.key;
  if (e.remaining > 1) {
    e.remaining--;
    if (d.op !== "freeze" && !(d.op === "enemy" && k === 3019))
      e.optional = false;
    if (choices(s, e).some((m) => m.kind === "pick")) {
      s.steps.unshift(e);
      return;
    }
    if (k === 3006 && d.op === "top") d.ops.push("reorder");
  }
  run(s, e, true);
}

type Action = {
  program: string;
  idx?: number;
  byName?: boolean;
  target?: number;
};
function actions(s: State, u: Unit, i: number): Action[] {
  const p = s.players[s.active],
    q = s.players[other(s.active)],
    persona = i === 1;
  const live = allies(p),
    f = up(p),
    v = p.soul.length;
  const one = (program: string, idx?: number, byName = false): Action[] => [
    { program, idx, byName },
  ];
  if (persona)
    switch (u.key) {
      case 3001:
        if (
          f >= 3 &&
          v >= 6 &&
          allies(q).some((j) => !q.personaSet || !protectedAlly(q, j))
        )
          return one("flip:3 vent:6 forceRide", 1);
        break;
      case 3002:
        if (f && live.length) return one("flip allySoul forceRetire amon", 1);
        break;
      case 3006:
        if (f >= 2 && v >= 6)
          return one("flip:2 draw:2 handSoul soulPeek", p.personaSet ? 1 : 0);
        break;
      case 3008:
        if (p.personaSet && live.some((j) => !p.field[j]!.rest))
          return one("rest ?rest", 0);
        if (live.filter((j) => !p.field[j]!.rest).length >= 2)
          return one("rest:2 personal:5", 0);
        break;
      case 3009:
        if (p.personaSet && f) return one("path", 1);
        if (f >= 2) return one("flip:2 rose", 1);
        break;
      case 3013: {
        const result: Action[] = [];
        if (p.personaSet) {
          if (p.deck.length)
            result.push({ program: "essence look:3 top top order", idx: 0 });
          if (f && v >= 2 && p.deck.length)
            result.push({
              program: "flip vent:2 reveal ?enemy peek",
              idx: 1,
              target: -2,
            });
          return result;
        }
        if (p.deck.length)
          result.push({ program: "essence peek draw", idx: 0 });
        if (f >= 2 && v >= 4)
          result.push({ program: "flip:2 vent:4 sweep", idx: 1, target: -2 });
        return result;
      }
      case 3018:
        if (v >= 6 && f >= 2)
          return one(
            "flip:2 personal:5 critical galahad",
            p.personaSet ? 1 : 0,
          );
        break;
      case 3019:
        if (f >= 2 && p.hand.length) return one("flip:2 discard ?enemy:2", 1);
        break;
      case 3020:
        if (live.some((j) => !p.field[j]!.rest))
          return one(p.personaSet ? "rest ?rest" : "rest personal:5", 0);
        break;
      case 4001:
        if (f >= 2 && live.length >= 3)
          return one("flip:2 retire:3 personal:10 critical phantom", 1);
        break;
      case 4024:
        if (!allies(q).length && p.hand.length) return one("discard drive", 1);
        break;
      case 4027:
        if (p.personaSet && live.some((j) => j >= 3 && !p.field[j]!.rest))
          return one("rest", 0);
        break;
      case 4032:
        if (p.personaSet && f && v >= 3)
          return one("flip vent:3 ?freeze:3 restOthers", 1);
        if (f >= 2 && v >= 4) return one("flip:2 vent:4 freezeAll", 1);
        break;
    }
  if (u.key === 4021 && f) return one("flip personal:5 gusion", 0);
  if (!persona)
    switch (u.key) {
      case 3024:
        if (f) return one("flip selfSoul look:5 ?top shuffle");
        break;
      case 3046:
        return one("selfSoul" + (v >= 5 ? " grant" : ""));
      case 3047:
      case 3054:
      case 3075:
        return one("selfSoul draw", 1);
      case 3061:
        return one("retireThis front:3");
      case 3079:
        return one("selfSoul front:3");
      case 4003:
        if (!u.rest && live.length < 5)
          return one("restThis ?library shuffle", 1, true);
        break;
      case 4009:
        if (f && live.length >= 2)
          return one("flip retire ?library shuffle", 1, true);
        break;
      case 4030:
        if (!u.rest) return one("restThis grant", 0);
        break;
      case 4046:
        if (!u.rest) return one("restThis draw discard", 0);
        break;
      case 4051:
        return one("selfSoul peek");
      case 4059:
        return one("selfSoul persona:5");
      case 4067:
        return one("selfSoul restEnemy");
      case 4073:
        return one("selfSoul grant");
    }
  return [];
}
export function mainMoves(s: State, moves: Move[]) {
  const p = s.players[s.active];
  function add(slot: number, target = -1) {
    moves.push({
      kind: "skill",
      effect: "approved",
      slot,
      target,
      payment: [],
    });
  }
  p.hand.forEach((c, i) => {
    if (!p.personaSet && c.key === 3009) add(-1, i);
  });
  p.field.forEach((u, i) => {
    if (!u || u.key < 3000 || u.key >= 5000) return;
    for (const a of actions(s, u, i)) {
      const token = limit(u, a.idx, a.byName, p.personaSet);
      if (!token || !p.usedSkills?.includes(token)) add(i, a.target);
    }
  });
}
export function activate(s: State, m: SkillMove, c: Card) {
  const id = s.active,
    p = s.players[id],
    i = m.slot;
  if (i === -1) {
    p.deck.push(...p.hand.splice(m.target, 1));
    recordReveal(s, id, c.key, c.key);
    begin(s, id, c, i, "?library shuffle");
    return;
  }
  const a = actions(s, p.field[i]!, i).find(
    (a) => (a.target ?? -1) === m.target,
  );
  if (!a || !mark(p, limit(c, a.idx, a.byName, p.personaSet)))
    throw Error("Invalid BT03/04 ACT");
  begin(s, id, c, i, a.program);
}

function placed(s: State, id: Seat, i: number, c: Card, prev?: Card) {
  const p = s.players[id],
    q = s.players[other(id)],
    u = p.field[i]!,
    k = c.key,
    v = i === 1,
    origin = u.approvedData?.origin;
  const act = (ops: string, idx?: number, byName = false) =>
    begin(s, id, c, i, ops, idx, byName);
  if (prev) {
    const chain = chains.find((r) => r[0] === prev.key);
    if (chain) {
      if (chain[1] === k) begin(s, id, prev, 1, "?library shuffle");
      else draw(p);
    }
    switch (prev.key) {
      case 3025:
      case 3032:
        begin(s, id, prev, 1, "path");
        break;
      case 3037:
      case 3039:
        if (!s.rideLocked && s.phase === "ride") draw(p);
        break;
      case 3040:
        begin(s, id, prev, 1, "?flip draw");
        break;
      case 3064:
        if (k === 3018) essence(s, id, 2);
        break;
      case 3067:
        if (k === 3064) essence(s, id);
        break;
      case 3073:
        if (k === 3007) begin(s, id, prev, 1, "peek");
        break;
    }
  }
  if (!v) {
    const leader = p.field[1]!;
    if (
      leader.key === 3043 ||
      leader.key === 3057 ||
      (leader.key === 3050 && origin === "hand")
    )
      begin(s, id, leader, 1, "?offer essence");
    if (
      (leader.key === 3050 && origin === "soul") ||
      (leader.key === 3057 && dinosaur(c))
    )
      grant(u, 3, leader, "Call");
    if (chains.some((r) => r[1] === k)) act("?discardThree ?library shuffle");
  }
  switch (k) {
    case 3003:
      if (v) act("?soul");
      break;
    case 3006:
      if (v && p.personaSet && has(p, 3007)) act("?handSoul exchange");
      break;
    case 3009:
      if (v && p.personaSet) act("?library shuffle");
      break;
    case 3018:
      if (v && p.personaSet && prev?.key === 3064 && has(p, 3037, 3067))
        act("?handSoul exchange");
      break;
    case 3005:
    case 3024:
    case 3044:
      essence(s, id);
      break;
    case 3007:
      if (v && has(p, 3073, 3039)) essence(s, id, 2);
      break;
    case 3010:
      essence(s, id);
      if (opposing(q).length) act("?path");
      break;
    case 3026:
      if (opposing(q).some((j) => info(q.field[j]!).grade <= 1))
        act("?flip enemy");
      break;
    case 3027:
      act("draw handSoul");
      break;
    case 3029:
      act("look:2 top");
      break;
    case 3040:
      act("peek");
      break;
    case 3053:
      if (!v && origin === "soul") grant(u, 5, c, "Call from Soul");
      break;
    case 3069:
      if (!v && origin === "deck") act("peek");
      break;
    case 4002:
      act("?path");
      break;
    case 4003:
      if (!v && p.hand.length) act("?flip discard draw:2", 0, true);
      break;
    case 4013:
      if (!v) act("?flip personal:5 persona:5");
      break;
    case 4019:
      if (v) act("?flip look:5 ?top shuffle");
      break;
    case 4020:
    case 4042:
      if (k === 4042 || !p.personaSet || v) act("?discard ?library shuffle");
      break;
    case 4022: {
      const top = p.deck.at(-1);
      if (!top) break;
      recordReveal(s, id, k, top.key);
      s.log.push(info(c).name + " revealed " + info(top).name + ".");
      if (isOrder(top)) p.drop.push(p.deck.pop()!);
      else act("topCall circle");
      break;
    }
    case 4024:
      if (opposing(q).length) act("?path");
      break;
    case 4025:
      if (!v) act("?vent personal:5");
      break;
    case 4033:
      act("look:2 ?top order");
      break;
    case 4045:
      if (!v && !u.approvedData?.normal) act("?vent counter", 0, true);
      break;
  }
}

function retired(s: State, id: Seat, c: Card, source?: Card) {
  const p = s.players[id],
    q = s.players[other(id)],
    v = p.field[1]!,
    flags = (p.approvedData ??= {});
  flags.middleRetired = (flags.middleRetired ?? 0) + 1;
  flags.retired = true;
  if (source || flags.retireEffect) flags.ownRetired = true;
  if (id === s.active) {
    for (let i = 0; i < 6; i++) {
      const x = p.field[i];
      if (
        x &&
        ((x.key === 3004 && (i === 1 || !p.personaSet)) ||
          x.key === 3058 ||
          (i !== 1 && x.key === 3035))
      )
        grant(x, 3, x, "Ally retired");
    }
  }
  if (v.key === 3058 && flags.middleRetired === 2 && mark(p, limit(v, 1)))
    begin(s, id, v, 1, "counter");
  for (const j of allies(q)) {
    const u = q.field[j]!;
    if (u.key === 3078 && mark(q, limit(u, 1)))
      grant(q.field[1]!, 3, u, "Opposing Ally retired");
    if (u.key === 4038 && id !== s.active && mark(q, limit(u, 0)))
      grant(u, 3, u, "Opposing Ally retired");
  }
  if (c.key === 3033 || c.key === 3059)
    begin(s, id, c, -1, "?discard ?library shuffle", 0, true);
  if (
    (source || flags.retireEffect) &&
    c.key === 3060 &&
    mark(p, limit(c, 1, true))
  )
    begin(s, id, c, -1, "front:3");
  if (!source) return;
  if (c.key === 4049 && source.id === v.id && named(v, "Blaster"))
    grant(v, 5, c, "Retired");
  if (c.key === 4050 && mark(p, limit(c, 1, true))) draw(p);
}

// Pure forecast used only before declaration. Once committed, these contributions
// are locked to the attack, even if a later effect changes either board.
export function previewAttack(
  s: State,
  from: number,
  to: number,
  boosted: boolean,
) {
  const id = s.active,
    p = s.players[id],
    q = s.players[other(id)],
    c = p.field[from]!;
  const v = from === 1,
    k = c.key,
    a = p.field[1]!;
  let amount = 0;
  if (k === 3077 && allies(q).length <= 2) amount += 5;
  if (k === 3021 && boosted) amount += 5;
  if (k === 4018 && to === 1) amount += q.approvedData?.retired ? 5 : 3;
  if (!v) {
    const pairs: Record<number, string> = {
      4010: "Blaster",
      4043: "Blaster",
      4055: "Enigman",
      4062: "Giraffa",
      4071: "Amber Dragon",
      4075: "Blau",
    };
    if (pairs[k] && (k !== 4010 || to === 1))
      amount += named(a, pairs[k]) ? 5 : 3;
  }
  const b = boosted ? p.field[from + 3] : null;
  if (b?.key === 4047 && k === 4024) amount += 5;
  if (b?.key === 4057 && v && p.damage.length >= 4) amount += 5;
  if (b?.key === 4058 && v && power(s, id, from) >= 14) amount += 3;
  return amount;
}
function attack(s: State, id: Seat, i: number, c: Card) {
  const p = s.players[id],
    k = c.key,
    v = i === 1,
    a = s.attack!,
    b = a.boost ? p.field[i + 3] : null,
    leader = p.field[1]!;
  const stat = power(s, id, i);
  (a.approvedData ??= {}).beforeBoost = stat;
  if (p.personaSet && b) a.approvedData.middleBooster = b.id;
  boost(s, previewAttack(s, i, a.to, a.boost));
  const act = (ops: string, idx?: number) => begin(s, id, c, i, ops, idx);
  if (v)
    switch (k) {
      case 3004:
        if (allies(p).length) act("?flip retire front:5", 1);
        break;
      case 3020:
        if (
          p.personaSet &&
          (a.to !== 1 || stat < 14 || !mark(p, limit(c, 1, false, true)))
        )
          break;
        if (stat >= 14) critical(s);
        if (stat >= 24) act("?flip moreDrive");
        break;
      case 3022:
        essence(s, id, 2);
        break;
      case 3070:
        if (p.soul.length >= 6) act("?flip draw personal:5", 1);
        break;
      case 4004:
        if (stat >= 15 && mark(p, limit(c, 1, false, p.personaSet))) {
          if (p.personaSet && stat >= 25) act("path");
          else {
            critical(s);
            if (stat >= 25) a.drive++;
          }
        }
        break;
      case 4005:
        if (allies(p).length && (!p.personaSet || a.to === 1))
          act("?flip allySoul ?freeze:2", 1);
        break;
      case 4029:
        if (stat >= 13) critical(s);
        break;
    }
  else
    switch (k) {
      case 3070:
        if (p.soul.length >= 6 && mark(p, limit(c, 0))) act("draw bottomHand");
        else if (
          p.personaSet &&
          p.soul.length < 6 &&
          p.hand.length &&
          mark(p, limit(c, 0, false, true))
        )
          act("bottomHand draw");
        break;
      case 3080:
        if (mark(p, limit(c, 0)))
          grant(leader, leader.critical >= 2 ? 5 : 3, c, "Attack");
        break;
      case 4028:
        if (b && mark(p, limit(c, 0))) grant(leader, 5, c, "Boosted");
        break;
      case 4029:
        if (power(s, id, 1) >= 20) act("?vent platinum", 1);
        break;
    }
  if (k === 3034) act("?retire draw blast:5", 0);
  if (k === 3072 && p.soul.length >= 6 && mark(p, limit(c, 0)))
    act("draw bottomHand blast:3");
  if (!b) return;
  switch (b.key) {
    case 3030:
      if (mark(p, limit(b, 0))) essence(s, id);
      break;
    case 3038:
      if (p.soul.length >= 6 && mark(p, limit(b, 0)))
        begin(s, id, b, i + 3, "draw bottomHand blast:3");
      break;
    case 4057:
      if (v && p.damage.length >= 4 && offense(s, i, true) >= 25)
        begin(s, id, b, i + 3, "?flip guardLock");
      break;
  }
}

function closed(s: State, id: Seat, i: number, c: Card) {
  const p = s.players[id],
    a = s.attack!,
    v = i === 1,
    hit = !!a.approvedData?.middleHit;
  const before = a.approvedData?.beforeBoost ?? power(s, id, i);
  const act = (ops: string, idx?: number, byName = false) =>
    begin(s, id, c, i, ops, idx, byName);
  if (c.key === 3003 && !v)
    act(hit ? "?flip selfSoul soul" : "?flip vent selfSoul soul", 1, true);
  if (p.personaSet) {
    const booster = a.boost ? p.field[i + 3] : null;
    const sameBooster = booster && booster.id === a.approvedData?.middleBooster;
    const leader = p.field[1]!;
    if (
      leader.key === 4020 &&
      sameBooster &&
      [4081, 4082].includes(booster.key)
    )
      begin(s, id, leader, 1, "?shift", 1);
    if (v)
      switch (c.key) {
        case 3004:
          if (a.approvedData?.gigarexSlot !== undefined) act("?recover");
          break;
        case 4006:
          if (a.to !== 1) break;
          if (hit && opposing(s.players[other(id)]).length) act("?path", 1);
          if (!hit && has(p, 4018)) act("?vent look:5 ?top shuffle", 1);
          break;
        case 4008:
          if (!hit && sameBooster && has(p, 4019))
            act("?offer returnBooster", 2);
          break;
        case 4027:
          if (hit && before >= 12) act("stand", 1);
          if (!hit && before >= 17 && p.field.slice(3).some(Boolean))
            act("?vent backStand", 1);
          break;
      }
  }
  if (
    c.key === 3008 &&
    v &&
    p.field.every((u) => !u || u.rest) &&
    (p.personaSet
      ? allies(p).length >= 3 && p.hand.length >= 1
      : p.hand.length >= 2)
  )
    act(
      p.personaSet ? "?flip:2 discard restand" : "?flip:2 discard:2 restand",
      1,
    );
  if (c.key === 4012 && before >= 14) {
    if (hit && mark(p, limit(c, 1))) draw(p);
    else if (!hit) act("?flip draw", 1);
  }
}
function result(s: State, id: Seat, i: number, c: Card, hit: boolean) {
  const p = s.players[id],
    q = s.players[other(id)],
    a = s.attack!,
    v = i === 1,
    b = a.boost ? p.field[i + 3] : null;
  (a.approvedData ??= {}).middleHit = hit;
  if (!hit) return;
  const before = a.approvedData?.beforeBoost ?? power(s, id, i);
  const act = (ops: string, idx?: number, byName = false) =>
    begin(s, id, c, i, ops, idx, byName);
  if (v) {
    for (const j of allies(p)) {
      const u = p.field[j]!;
      if (u.key === 4015) {
        begin(s, id, u, j, "?rest:4 restand", 0, true);
        break;
      }
    }
    switch (c.key) {
      case 4005:
        if (a.approvedData?.giraffa?.length) act("enemy");
        break;
      case 4006:
        if (!p.personaSet && opposing(q).length) act("?path", 1);
        break;
      case 4008:
        if (p.hand.length >= 2) act("?flip:2 discard:2 restand", 1);
        break;
      case 4027:
        if (!p.personaSet && before >= 12 && mark(p, limit(c, 0))) act("stand");
        break;
      case 4040:
        act("?vent:2 draw:2", 2);
        break;
    }
  } else
    switch (c.key) {
      case 3015:
        act("?flip selfSoul soul", 0, true);
        break;
      case 4034:
        act("?flip draw", 0);
        break;
      case 4040:
        act("?vent draw", 1);
        break;
    }
  switch (c.key) {
    case 3051:
      if (mark(p, limit(c, 0))) {
        essence(s, id);
        if (p.field[i]?.approvedData?.origin === "soul") draw(p);
      }
      break;
    case 3071:
      act("look:2 top");
      break;
    case 3076:
      essence(s, id, q.approvedData?.retired ? 2 : 1);
      break;
    case 4016:
      act("freeze");
      break;
    case 4019:
    case 4025:
      if (mark(p, limit(c, c.key === 4019 ? 1 : 0))) act("counter");
      break;
    case 4054:
    case 4070:
      act("grant");
      break;
  }
  if (!b) return;
  const rear = (ops: string, idx?: number, byName = false) =>
    begin(s, id, b, i + 3, ops, idx, byName);
  switch (b.key) {
    case 3030:
      rear("?flip selfSoul soul", 1, true);
      break;
    case 3049:
    case 3056:
    case 3063:
      rear("essence recycle");
      break;
    case 4007:
    case 4074:
      rear("enemy");
      break;
    case 4036:
      if (allies(q).length) rear("?flip freeze");
      break;
    case 4065:
      rear("?offer selfSoul counter");
      break;
    case 4078:
      if (v && mark(p, limit(b, 0))) rear("counter");
      break;
    case 4080:
      rear("counter recycle");
      break;
    case 4081:
      rear("?vent bounce");
      break;
  }
}
function stood(s: State, id: Seat, i: number, c: Card) {
  const p = s.players[id],
    battle = !!s.attack || s.phase === "battle";
  if (i !== 1) {
    if (c.key === 4034) begin(s, id, c, i, "?flip selfSoul draw:2");
    if (c.key === 4052 && mark(p, limit(c, 1))) begin(s, id, c, i, "grant");
    if (c.key === 4076 && battle && mark(p, limit(c, 0)))
      grant(p.field[i]!, 3, c, "Stand");
  }
  for (const j of allies(p)) {
    const u = p.field[j]!;
    if (i !== 1 && i !== j && u.key === 3082 && mark(p, limit(u, 0)))
      stand(s, id, j);
    if (i === 1 && battle && named(c, "Enigman") && u.key === 4060)
      stand(s, id, j);
  }
}
export function hook(
  s: State,
  kind: string,
  id: Seat,
  i: number,
  c: Card,
  prev?: Card,
) {
  const p = s.players[id],
    leader = p.field[1]!;
  switch (kind) {
    case "main":
      if (leader.key === 3001 || leader.key === 4032) {
        essence(s, id);
        if (leader.key === 3001 || !p.personaSet)
          grant(leader, 5, leader, "Main phase");
      }
      break;
    case "rideStart":
      if (moon[leader.key]) begin(s, id, leader, 1, "look:5 ?top order");
      break;
    case "placement":
      placed(s, id, i, c, prev);
      break;
    case "retire":
      retired(s, id, c, prev);
      break;
    case "attack":
      attack(s, id, i, c);
      break;
    case "stand":
      stood(s, id, i, c);
      break;
    case "rest": {
      const q = s.players[other(id)];
      if (i !== 1)
        for (const j of allies(q)) {
          const u = q.field[j]!;
          if (u.key === 4068 && mark(q, limit(u, 1))) stand(s, other(id), j);
        }
      break;
    }
    case "hit":
    case "miss":
      result(s, id, i, c, kind === "hit");
      break;
    case "close":
      if (p.personaSet || [3003, 3008, 4012].includes(c.key))
        closed(s, id, i, c);
      break;
    case "soul":
    case "essence":
      if (id !== s.active) break;
      for (const u of p.field)
        if (u?.key === 3012) grant(u, 3, u, "Added to Soul");
      if (
        leader.key === 3043 &&
        info(c).grade === 3 &&
        mark(p, limit(leader, 1))
      )
        grant(leader, 5, leader, "Grade 3 in Soul");
      break;
    case "drive": {
      if (leader.key === 4009) boost(s, 3);
      const g = info(c).grade;
      if (g !== 2 && g !== 3) break;
      for (const j of allies(p)) {
        const u = p.field[j]!;
        if (u.key !== 3041 && u.key !== 3042) continue;
        stand(s, id, j);
        if (g === 3) {
          const x = u.key === 3041 ? u : p.field[(j + 3) % 6];
          if (x?.key === 3041) grant(x, 3, u, "Grade 3 check");
        }
      }
      break;
    }
    case "end":
      if (p.approvedData?.restorePersona) {
        begin(s, id, p.approvedData.restorePersona, 1, "restore");
        delete p.approvedData.restorePersona;
      }
      break;
  }
}
