import { protectedAlly } from "./approved-passive";
import { skillsFor, skillUsageKey } from "./cards";
import type { Card } from "./cards";
import { info, isOrder } from "./cards";
import {
  type State,
  type Seat,
  type Player,
  type Unit,
  type Move,
  type SkillMove,
  ride,
  place,
  shuffle,
} from "./game";
import { retire, returnToDeck, type Effect, type Mode } from "./bt01";
import { grant, power, offense } from "./battle";
import { recordReveal } from "./reveals";
import { approvedHook } from "./approved";

const slots = [0, 2, 3, 4, 5];
const all = [0, 1, 2, 3, 4, 5];
const allies = (p: Player) => slots.filter((i) => p.field[i]);
const face = (p: Player) => p.damage.filter((d) => d.up).length;
const name = (c: Card) => info(c).name;
const grade = (c: Card) => info(c).grade;
const simple = ({ id, key }: Card) => ({ id, key });
const meta = (u: Unit | Player) => (u.approvedData ??= {});
const same = (a: Unit, b: Unit) =>
  name(a) === name(b) ||
  ((a.key === 5001 || a.approvedData?.mandala) &&
    (b.key === 5001 || b.approvedData?.mandala));
const chimera = (c: Card) => [3027, 3028, 3044, 5008, 6013].includes(c.key);
const copy = (p: Player, c: Card) => p.hand.some((h) => name(h) === name(c));
const rich = (p: Player, x: number, y = 0) =>
  face(p) >= x && p.soul.length >= y;
const battle = (s: State) =>
  ["battle", "drive", "guard", "damage"].includes(s.phase);
const has = (p: Player, k: number) => p.soul.some((c) => c.key === k);
const vacant = (p: Player) => slots.filter((i) => !p.field[i]);
function draw(p: Player, n = 1) {
  while (n-- && p.deck.length) p.hand.push(p.deck.pop()!);
}
const skills = (p: Player, c: Card) => skillsFor(c, true, true, !!p.personaSet);
const raizer = (p: Player, c: Card) =>
  p.personaSet ? /raizer/i.test(name(c)) : name(c).includes("Raizer");
function token(p: Player, c: Card, index?: number) {
  const sk =
    index === undefined
      ? skills(p, c).find((a) => a.limit === "copy-turn")
      : skills(p, c)[index];
  if (sk?.limit !== "copy-turn") return;
  return skillUsageKey(c, sk);
}
function unused(p: Player, t?: string) {
  return !t || !p.usedSkills?.includes(t);
}
function mark(p: Player, t?: string) {
  if (t) (p.usedSkills ??= []).push(t);
}
function once(p: Player, c: Card, i?: number) {
  const t = token(p, c, i);
  if (!unused(p, t)) return false;
  mark(p, t);
  return true;
}
function step(
  s: State,
  seat: Seat,
  c: Card,
  op: string,
  label: string,
  mode: Mode = "option",
  optional = false,
  options: Record<string, unknown> = {},
) {
  const e: Effect = {
    kind: "effect",
    seat,
    key: c.key,
    mode,
    optional,
    remaining: 1,
    source: simple(c),
    approved: { op, label, ...options },
  };
  s.steps.push(e);
  return e;
}
function withdraw(
  s: State,
  id: Seat,
  i: number,
  zone: "soul" | "hand" | "bottom",
) {
  const p = s.players[id],
    u = p.field[i]!;
  p.field[i] = null;
  p.drop.push(...(u.under ?? []));
  if (zone === "bottom") p.deck.unshift(simple(u));
  else {
    p[zone].push(simple(u));
    approvedHook(s, zone === "soul" ? "soul" : "bounce", id, i, u);
  }
}
function essence(s: State, id: Seat) {
  const p = s.players[id],
    c = p.deck.pop();
  if (c) {
    p.soul.push(c);
    approvedHook(s, "essence", id, -1, c);
  }
  return c;
}
function stand(s: State, id: Seat, i: number) {
  const u = s.players[id].field[i];
  if (!u?.rest) return;
  u.rest = false;
  approvedHook(s, "stand", id, i, u);
}
function rest(s: State, id: Seat, i: number) {
  const u = s.players[id].field[i];
  if (!u || u.rest) return;
  u.rest = true;
  approvedHook(s, "rest", id, i, u);
}
function costRetire(s: State, id: Seat, i: number, c: Card) {
  const p = s.players[id];
  meta(p).retireSource = simple(c);
  retire(s, p, i);
  delete meta(p).retireSource;
}
function peek(s: State, id: Seat, c: Card) {
  approvedHook(s, "look", id, -1, c);
}
function duplicate(p: Player, i: number) {
  const c = p.field[i]!;
  return allies(p).some((j) => j !== i && same(c, p.field[j]!));
}
const acts: Record<number, (p: Player, i: number) => boolean> = {
  5029: (p, i) =>
    rich(p, 1) && !all.some((j) => j !== i && p.field[j]?.key === 5029),
  5032: (p) => rich(p, 0, 1),
  5033: (p, i) =>
    rich(p, 1) && !all.some((j) => j !== i && p.field[j]?.key === 5033),
  5034: (p) => p.hand.length > 0,
  5047: (p) => rich(p, 1),
  5048: (p, i) => !p.field[i]!.rest && p.deck.length > 0,
  5052: (p) => !!p.deck.length,
  5053: (p, i) =>
    all.some((j) => i !== j && p.field[j] && grade(p.field[j]!) === 0),
  5055: () => true,
  5060: (p, i) =>
    allies(p).some(
      (j) =>
        i !== j &&
        all.some(
          (k) =>
            k !== i && k !== j && p.field[k] && same(p.field[k]!, p.field[j]!),
        ),
    ),
  5062: (p) => p.damage.some((d) => !d.up),
  5065: () => true,
  5067: (p) => rich(p, 1) && (allies(p).length > 1 || p.field[1]?.key === 4001),
  5072: (p) => rich(p, 1) && (allies(p).length > 1 || p.field[1]?.key === 4),
  5074: (p, i) => rich(p, 1) && p.field[i]!.rest,
  5075: (p, i) =>
    !p.field[i]!.rest && allies(p).some((j) => p.field[j]?.approvedData?.stood),
  5077: () => true,
  5079: (p) => !!p.deck.length,
  5082: (p) => p.damage.some((d) => !d.up),
  6005: (p) => !!p.personaSet && rich(p, 1) && !!p.hand.length,
  6006: (p) => !!p.deck.length,
  6009: (p, i) => !p.field[i]!.rest,
  6015: (p) => rich(p, 0, 1) && allies(p).length > 1,
  7001: (p) => !!p.deck.length,
  7014: (p) => allies(p).length > 1,
  7028: (p, i) =>
    !p.field[i]!.rest &&
    allies(p).some((j) => j !== i && grade(p.field[j]!) === 0) &&
    allies(p).some((j) => grade(p.field[j]!) === 2),
  7034: (p) => rich(p, 1),
};
export function mainMoves(s: State, moves: Move[]) {
  const p = s.players[s.active];
  p.field.forEach((u, i) => {
    if (!u || !acts[u.key]?.(p, i)) return;
    const a = skills(p, u).find((a) => a.timing === "ACT");
    if (
      !a ||
      (i === 1 ? a.zone === "Ally" : a.zone === "Persona") ||
      !unused(p, token(p, u, skills(p, u).indexOf(a)))
    )
      return;
    moves.push({
      kind: "skill",
      effect: "approved",
      slot: i,
      target: -1,
      payment: [],
    });
  });
}
export function activate(s: State, m: SkillMove, c: Card) {
  const id = s.active,
    p = s.players[id],
    u = p.field[m.slot]!;
  mark(
    p,
    token(
      p,
      c,
      skills(p, c).findIndex((x) => x.timing === "ACT"),
    ),
  );
  const ask = (
    op: string,
    label: string,
    mode: Mode = "option",
    optional = false,
  ) => step(s, id, c, op, label, mode, optional);
  switch (c.key) {
    case 5032:
      ask("alias", "Gain Mandala Lord name", "vent");
      break;
    case 5034:
      withdraw(s, id, m.slot, "bottom");
      ask("hand", "Call from hand", "handCall", true);
      break;
    case 5048:
      rest(s, id, m.slot);
      draw(p);
      ask("discard", "Discard 1", "discard");
      break;
    case 5075:
    case 6009:
      rest(s, id, m.slot);
      ask("power", "Choose a unit", "grant");
      break;
    case 6006:
    case 5079:
      if (c.key === 5079) withdraw(s, id, m.slot, "soul");
      essence(s, id);
      if (p.deck.length) {
        peek(s, id, c);
        ask("peek", "Top or bottom", "peek");
      }
      break;
    case 6015:
      ask("king", "Vent 1", "vent");
      break;
    case 7001:
      essence(s, id);
      draw(p);
      ask("bottom", "Place a card on the bottom", "return");
      break;
    case 7028:
      rest(s, id, m.slot);
      ask("bounce", "Return another grade 0 Ally", "bounce");
      break;
    case 5052:
    case 5053:
    case 5055:
    case 5060:
    case 5062:
    case 5065:
    case 5077:
    case 5082:
    case 7014:
      withdraw(s, id, m.slot, "soul");
      if (c.key === 5052) draw(p);
      else if (c.key === 5077) grant(p.field[1]!, 5, c, "Soul");
      else if ([5062, 5082].includes(c.key))
        ask("refund", "Counter Flip", "counter");
      else if ([5060, 7014].includes(c.key))
        ask("bounce", "Return an Ally", "bounce");
      else ask("power", "Choose a unit", "grant");
      break;
    default:
      ask("pay", "Flip", "flip");
  }
}
export function previewAttack(
  s: State,
  from: number,
  to: number | undefined,
  boost: boolean,
) {
  const p = s.players[s.active],
    q = s.players[1 - s.active],
    c = p.field[from]!,
    b = boost ? p.field[from + 3] : null;
  const n = allies(p).length,
    boss = name(p.field[1]!);
  let a = 0;
  switch (c.key) {
    case 5014:
      if (from !== 1 && boss.includes("Blaster")) a = 3;
      break;
    case 5018:
      if (from !== 1) a = boss.includes("Blaster") ? 5 : 3;
      break;
    case 5021:
      if (to === 1 && n - (from !== 1 ? 1 : 0) >= 2)
        a = n - (from !== 1 ? 1 : 0) >= 4 ? 5 : 3;
      break;
    case 5024:
      if (b) a = b.key === 5050 ? 5 : 3;
      break;
    case 5025:
      if (n >= 3) a = n === 5 ? 5 : 3;
      break;
    case 5038:
      if (from !== 1) a = boss.includes("Overlord") ? 5 : 3;
      break;
    case 5069:
      if (from !== 1 && p.soul.length >= 6) a = 5;
      break;
    case 6010:
      if (n > allies(q).length) a = 5;
      break;
    case 7008:
      a = p.approvedData?.bounced ? 5 : 3;
      break;
  }
  if (b) {
    if (
      (b.key === 5015 && c.key === 5014) ||
      (b.key === 5050 && c.key === 5024)
    )
      a += 5;
    if (
      (b.key === 5039 && name(c).includes("Overlord")) ||
      [6020, 6033].includes(b.key) ||
      (b.key === 7032 && c.key === 7033 && unused(p, token(p, b)))
    )
      a += 3;
    if (c.key === 6003 && [32, 6020].includes(b.key)) a += 5;
    for (const r of [c, b])
      if (r.key === 7012 && n >= 4 && unused(p, token(p, r))) a += 3;
    if (b.key === 5057 && unused(p, token(p, b))) a += 3;
  } else if (c.key === 7012 && n >= 4 && unused(p, token(p, c))) a += 3;
  return a;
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
    opp = id === 0 ? 1 : 0,
    q = s.players[opp],
    v = p.field[1]!,
    k = c.key,
    u = p.field[i],
    a = s.attack;
  const rear = i !== 1,
    field = allies(p),
    hasAlly = (n: number) => field.some((j) => p.field[j]!.key === n);
  const from = u?.approvedData?.origin;
  const ask = (
    op: string,
    label: string,
    mode: Mode = "option",
    opt = false,
    options: Record<string, unknown> = {},
  ) => step(s, id, c, op, label, mode, opt, options);
  const pay = (n = 1, y = 0, extra: Record<string, unknown> = {}) => {
    const limit = token(
      p,
      c,
      k === 6035
        ? 1
        : skills(p, c).findIndex(
            (x) => x.timing === "AUTO" && x.limit === "copy-turn",
          ),
    );
    if (!rich(p, n, y) || !unused(p, limit)) return;
    const e = ask("pay", "Flip", "flip", true, { vent: y, limit, ...extra });
    e.remaining = n;
  };
  const buff = (amount: number) => {
    if (u) grant(u, amount, c, "Skill");
  };
  const watch = (key: number, amount: number) =>
    p.field.forEach((r) => {
      if (r?.key === key && once(p, r)) grant(r, amount, r, "Skill");
    });
  switch (kind) {
    case "placement": {
      if (!u) return;
      if (!rear && prev) {
        if (prev.key === 6023) {
          const list = [essence(s, id), essence(s, id)]
            .filter(Boolean)
            .map((x) => x!.id);
          if (p.hand.length && list.length && vacant(p).length)
            step(
              s,
              id,
              prev,
              "feed",
              "Put a card into Soul",
              "handSoul",
              true,
              { list },
            );
        }
        if (prev.key === 6031)
          step(
            s,
            id,
            prev,
            "ridden",
            "Call as Rest or draw 1",
            "option",
            false,
            { options: ["Draw 1", "Call as Rest"] },
          );
        if (prev.key === 6034 && grade(c) === 3) {
          grant(u, 5, prev, "Ride");
          u.critical++;
        }
        if (prev.key === 7015) {
          if (k === 7024) {
            peek(s, id, prev);
            step(s, id, prev, "search", "Search top seven", "library", true, {
              list: p.deck.slice(-7).map((x) => x.id),
            });
          } else step(s, id, prev, "starter", "Call from Soul", "circle", true);
        }
        if (
          (prev.key === 7024 && k === 7011 && has(p, 7015)) ||
          (prev.key === 7011 && k === 7002 && has(p, 7024))
        )
          draw(p);
        if (name(c).includes("Riviere"))
          for (const j of field)
            if (p.field[j]?.key === 7011 && once(p, p.field[j]!))
              stand(s, id, j);
      }
      if (rear) {
        meta(u).battleCall = battle(s);
        for (const j of field) {
          const r = p.field[j]!;
          if (r.id === c.id) continue;
          if (
            ((r.key === 5046 && !u.approvedData?.normal) ||
              (r.key === 5059 && k === 5059) ||
              r.key === 5063) &&
            once(p, r)
          )
            grant(r, 3, r, "Ally placed");
          if (
            r.key === 7030 &&
            k === 7031 &&
            i < 3 &&
            !p.field[i + 3] &&
            unused(p, token(p, r))
          )
            step(s, id, r, "move", "Move behind Flows", "circle", true, {
              slot: i + 3,
              limit: token(p, r),
            });
          if (r.key === 7033 && k === 7030 && once(p, r)) {
            draw(p);
            step(s, id, r, "bottom", "Place one on bottom", "return");
          }
        }
      }
      const hand = from === "hand" || from === "normal";
      switch (k) {
        case 5001:
          if (!rear && (p.personaSet || field.length))
            pay(1, 1, p.personaSet ? { limit: undefined } : {});
          break;
        case 5002:
          if (
            p.personaSet &&
            !rear &&
            has(p, 2) !== has(p, 4024) &&
            p.hand.length &&
            vacant(p).length
          )
            pay(1, 0, {
              limit: undefined,
              missing: has(p, 2) ? 4024 : 2,
              recruit: true,
            });
          break;
        case 5005:
          if (p.personaSet && !rear && p.hand.some((x) => x.key === 4))
            ask(
              "feed",
              "Put Dragonic Overlord in Soul to draw",
              "handSoul",
              true,
            );
          break;
        case 5006:
          if (
            p.personaSet &&
            !rear &&
            p.hand.length &&
            vacant(p).some((j) => j < 3)
          )
            ask("discard", "Discard to call Miracle Beauty", "discard", true);
          break;
        case 5036:
          if (p.personaSet && !rear && vacant(p).length)
            ask(
              "reviveLow",
              "Call a grade 1 or lower unit as Rest",
              "drop02",
              true,
            );
          break;
        case 7002:
          if (p.personaSet && !rear && prev?.key === 7011) {
            peek(s, id, c);
            ask(
              "search",
              "Look at top five for Top Idol, Riviere",
              "library",
              true,
              { list: p.deck.slice(-5).map((x) => x.id) },
            );
          }
          break;
        case 7017:
          if (p.personaSet && rear && p.deck.length && unused(p, token(p, c)))
            ask(
              "charge",
              "Essence 1 instead of the return skill",
              "option",
              true,
              { limit: token(p, c) },
            );
          break;
        case 5003:
        case 5008:
          if (
            (k === 5003 || p.soul.length) &&
            rich(p, 1) &&
            (rich(p, 2) || p.soul.length > (k === 5008 ? 1 : 0))
          )
            ask("branch", "Choose a cost", "option", true);
          break;
        case 5009:
          if (!rear && (!p.personaSet || vacant(p).length))
            ask("hand", "Call up to one grade 0", "handCall", true);
          break;
        case 5012:
          if (hand) pay();
          break;
        case 5014:
          if (
            hand &&
            i < 3 &&
            rear &&
            p.hand.some((h) => h.key === 5015) &&
            unused(p, token(p, c))
          )
            ask("hand", "Call Kay behind Bedivere", "handCall", true, {
              limit: token(p, c),
            });
          break;
        case 5015:
          if (hand && i >= 3 && i !== 4) pay();
          break;
        case 5019:
          if (p.personaSet && p.soul.length < 6 && p.deck.length) {
            peek(s, id, c);
            ask("viewTop", "Look at the top card · keep it there", "option");
          } else if (p.soul.length >= 6 && q.hand.length) {
            s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
            (q.hiddenBind ??= []).push(
              ...q.hand.splice(s.seed % q.hand.length, 1),
            );
          }
          break;
        case 5020:
          if (
            rear &&
            !u.rest &&
            field.some((j) => j !== i && i % 3 === j % 3 && !p.field[j]!.rest)
          )
            ask(
              "bouncer",
              "Rest this and another Ally in this column",
              "grant",
              true,
            );
          break;
        case 5028:
          pay();
          break;
        case 5035:
        case 5045:
        case 6014: {
          if (!rear || !p.deck.length || (k === 6014 && (!hand || !once(p, c))))
            break;
          const top = p.deck.at(-1)!;
          recordReveal(s, id, k, top.key);
          if (k === 6014) {
            if (grade(top) === grade(v))
              ask("zenon", "Ride " + name(top), "option", true);
            else p.drop.push(p.deck.pop()!);
          } else if ([1, 2].includes(grade(top)))
            ask("circle", "Call " + name(top), "circle", false, {
              chosen: top.id,
              zone: "deck",
            });
          else {
            p.deck.unshift(p.deck.pop()!);
            if (
              k === 5045 &&
              field.filter((j) => grade(p.field[j]!) === 0).length >= 2
            )
              buff(5);
          }
          break;
        }
        case 5041:
        case 7021:
          if (rear && p.hand.length && (k === 5041 || hand))
            ask("discard", "Discard one", "discard", true);
          break;
        case 5064:
        case 5066:
          if (rear)
            ask("feedChoice", "Put into Soul", "option", true, {
              normal: u.approvedData?.normal,
            });
          break;
        case 5070:
        case 5081:
          if (rear && p.hand.length && unused(p, token(p, c)))
            ask("feed", "Put a hand card into Soul", "handSoul", true, {
              limit: token(p, c),
            });
          break;
        case 6001:
          if (!rear && field.some((j) => raizer(p, p.field[j]!)))
            ask(
              "raizers",
              "Put any number of Raizers in Soul",
              "sacrifice",
              true,
            );
          break;
        case 6002:
          if (!rear) pay(1, 1);
          break;
        case 6003:
          if (i < 3 && !p.field[i + 3] && (has(p, 32) || has(p, 6020)))
            ask(
              "soulCall",
              "Call Battleraizer behind this unit",
              "soulPick",
              true,
            );
          break;
        case 6004:
        case 6005:
          if (
            k === 6004 ? !rear : p.personaSet ? !rear && vacant(p).length : hand
          )
            ask("soulCall", "Call from Soul", "soulPick", true);
          break;
        case 6016:
        case 6026:
          ask("power", "Allow back row attack", "grant");
          break;
        case 6021:
          if (rear && from === "soul" && once(p, c)) {
            buff(5);
            if (
              (field.length > 1 && vacant(p).some((j) => j >= 3)) ||
              field.some((j) => j >= 3 && j !== i)
            )
              ask("otherSoul", "Move another Ally to Soul", "sacrifice", true);
          }
          break;
        case 6022:
          if (from === "soul") buff(3);
          peek(s, id, c);
          ask("topSoul", "Put one in Soul, bottom the other", "option");
          break;
        case 6024:
          if (rear && from === "soul" && once(p, c))
            for (const j of [0, 2])
              if (p.field[j]) grant(p.field[j]!, 3, c, "Soul call");
          break;
        case 6029:
          pay();
          break;
        case 6031:
          if (rear) ask("ready", "Stand another Machining Ally", "stand");
          break;
        case 6035:
          if (rear) pay(1, 1);
          break;
        case 7003:
          if (!rear && field.length)
            ask("returnAll", "Return any number of Allies", "bounce", true);
          break;
        case 7004:
          if (rear && hasAlly(7005) && once(p, c))
            ask("power", "Choose Perla", "grant");
          break;
        case 7010:
          if (rear && unused(p, token(p, c)))
            ask("bounce", "Return another normal Ally", "bounce", true, {
              limit: token(p, c),
            });
          break;
        case 7019:
        case 7026:
          if (rear) ask("power", "Choose another unit", "grant");
          break;
        case 7022:
          if (once(p, c)) {
            draw(p);
            draw(q);
            if (grade(v) >= 3 && p.soul.length)
              ask("duet", "Both may call as Rest", "vent", true);
          }
          break;
        case 7023:
          if (rear && once(p, c)) {
            if (p.approvedData?.returned?.includes(c.id) && p.deck.length > 1)
              ask("replaceEssence", "Choose Soul card", "option", false, {
                options: ["Essence 1", "Look at top two"],
              });
            else essence(s, id);
          }
          break;
        case 7035:
          if (rear && p.soul.length && unused(p, token(p, c)))
            ask("caravel", "Vent 1 to draw", "vent", true, {
              limit: token(p, c),
            });
          break;
      }
      break;
    }
    case "main":
      if (p.personaSet && k === 5007) {
        essence(s, id);
        if (p.hand.length)
          ask("feed", "Put a hand card into Soul to draw", "handSoul", true);
      } else if (
        [5007, 5027, 5036].includes(k) &&
        (!p.personaSet || k !== 5036)
      ) {
        essence(s, id);
        if (k === 5027) {
          if (p.damage.some((d) => !d.up))
            ask("refund", "Counter Flip", "counter");
        } else buff(5);
      }
      break;
    case "rideStart":
      delete s.rideLocked;
      if (
        q.field[1]?.key === 6002 &&
        grade(v) >= 3 &&
        [6027, 6028].every((key) =>
          allies(q).some((j) => q.field[j]?.key === key),
        )
      ) {
        if (p.hand.length)
          step(
            s,
            id,
            q.field[1]!,
            "rideTax",
            "Discard to enable normal ride",
            "discard",
            true,
          );
        else {
          s.rideLocked = true;
          if (q.personaSet)
            step(
              s,
              opp,
              q.field[1]!,
              "arrester",
              "Return an Arrester to hand",
              "bounce",
              true,
            );
        }
      }
      break;
    case "stand":
      for (const j of field) {
        const r = p.field[j]!;
        if (r.key === 5020 && i !== 1 && i % 3 === j % 3 && once(p, r) && u)
          grant(u, 3, r, "Stand");
        if (
          r.key === 6017 &&
          i !== j &&
          i % 3 === j % 3 &&
          r.rest &&
          once(p, r)
        )
          stand(s, id, j);
        if (
          r.key === 6032 &&
          i !== 1 &&
          i !== j &&
          name(c).includes("Machining") &&
          once(p, r)
        )
          grant(r, 3, r, "Stand");
        if (
          !p.personaSet &&
          k === 5006 &&
          rear &&
          i !== j &&
          j % 3 === i % 3 &&
          battle(s)
        )
          stand(s, id, j);
        if (
          r.key === 5039 &&
          battle(s) &&
          r.approvedData?.boosted === c.id &&
          p.soul.length &&
          unused(p, token(p, r))
        )
          step(s, id, r, "aermo", "Stand this booster", "vent", true, {
            limit: token(p, r),
          });
      }
      break;
    case "rest":
      if (rear && id === s.active) {
        const count = (meta(p).rests = (meta(p).rests ?? 0) + 1);
        for (const r of p.field)
          if (r?.key === 5073) {
            if ((meta(r).rests ?? 0) < 6) {
              meta(r).rests = (meta(r).rests ?? 0) + 1;
              grant(r, 1, r, "Ally Rested");
            }
            if (count === 3 && p.soul.length && unused(p, token(p, r)))
              step(
                s,
                id,
                r,
                "backStand",
                "Stand a back row Ally",
                "vent",
                true,
                { limit: token(p, r) },
              );
          }
      }
      break;
    case "retire":
      // Resolve only when the chosen card actually retires. Gancelot can replace retirement.
      if (p.approvedData?.skullVictim === c.id) {
        delete p.approvedData!.skullVictim;
        draw(q);
      }
      if (id === s.active) meta(p).retired = true;
      if (k === 5068 && prev && once(p, c)) draw(p);
      if (opp === s.active) {
        for (const r of q.field)
          if (r) {
            if (r.key === 6012 && once(q, r)) grant(r, 3, r, "Enemy retired");
            if (
              r.key === 5040 &&
              q.field[1] !== r &&
              s.phase === "main" &&
              (meta(r).retired ?? 0) < 2
            ) {
              meta(r).retired = (meta(r).retired ?? 0) + 1;
              grant(r, 5, r, "Enemy retired");
            }
          }
      }
      break;
    case "look":
      watch(5019, 3);
      break;
    case "bounce":
      meta(p).bounced = true;
      (meta(p).returned ??= []).push(c.id);
      if ([7006, 7017].includes(k)) pay();
      if (k === 7027 && field.length && once(p, c))
        ask("power", "Choose an Ally", "grant");
      if (
        v.key === 7003 &&
        (!p.personaSet ||
          (s.active === id && !v.approvedData?.lenaReturning)) &&
        once(p, v)
      )
        grant(v, 5, v, "Ally returned");
      if (battle(s))
        for (const j of field) {
          const r = p.field[j]!;
          if (r.key === 7029 && r.rest && once(p, r)) stand(s, id, j);
        }
      break;
    case "drive":
      if (
        [7016, 7018].includes(v.key) &&
        grade(c) === 3 &&
        field.length &&
        unused(p, token(p, v))
      )
        step(
          s,
          id,
          v,
          "bounce",
          "Return an Ally to call from hand",
          "bounce",
          true,
          { limit: token(p, v) },
        );
      break;
    case "end":
      if (
        p.personaSet &&
        field.filter((j) => p.field[j]?.approvedData?.kurama).length > 1
      )
        step(
          s,
          id,
          v,
          "kuramaEnd",
          "Choose a copy to put on the bottom first",
          "grant",
        );
      for (const j of field) {
        const r = p.field[j]!;
        if (
          r.approvedData?.kurama &&
          field.filter((l) => p.field[l]?.approvedData?.kurama).length > 1
        )
          continue;
        if (r.bottomAtEnd) withdraw(s, id, j, "bottom");
        else if (r.handAtEnd) withdraw(s, id, j, "hand");
      }
      for (const player of s.players)
        if (player.hiddenBind) {
          player.hand.push(...player.hiddenBind);
          delete player.hiddenBind;
        }
      break;
    case "discard":
      if (
        c.key === 5038 &&
        prev &&
        prev.id === v.id &&
        p.soul.length &&
        unused(p, token(p, c))
      )
        ask("burn", "Retire grade 1 or lower", "vent", true, {
          limit: token(p, c),
        });
      break;
    case "attack": {
      if (!a || !u) return;
      const b = a.boost ? p.field[i + 3] : null;
      let bonus = previewAttack(s, i, a.to, a.boost);
      if (b) {
        if ([6020, 6033].includes(b.key)) b.recycle = true;
        if (b.key === 5039 && name(c).includes("Overlord"))
          meta(b).boosted = c.id;
        if (b.key === 5037 && name(c).includes("Blaster") && p.soul.length)
          step(s, id, b, "boost", "Boosted unit +5K", "vent", true);
        if (b.key === 7032 && k === 7033) once(p, b);
        if (b.key === 5057 && once(p, b)) {
          bonus -= 3;
          grant(u, 3, b, "Boost");
          step(s, id, b, "power", "Choose another copy", "grant", true, {
            boosted: c.id,
            name: name(c),
          });
        }
        if (k === 6003 && [32, 6020].includes(b.key)) {
          bonus -= 5;
          buff(5);
        }
      }
      for (const r of [u, b])
        if (r?.key === 7012 && field.length >= 4 && once(p, r)) {
          bonus -= 3;
          grant(r, 3, r, "Attack or Boost");
        }
      a.attackBonus = (a.attackBonus ?? 0) + bonus;
      if (k === 6010 && field.length >= allies(q).length + 2)
        (a.approvedData ??= {}).pairGuard = true;
      if (k === 5002 && !rear && unused(p, token(p, c))) {
        const pair = [2, 4024].every(hasAlly),
          drive = has(p, 2) && has(p, 4024) && rich(p, 2) && p.hand.length > 0;
        const missing =
          p.personaSet && has(p, 2) !== has(p, 4024)
            ? has(p, 2)
              ? 4024
              : 2
            : undefined;
        const partial = missing && hasAlly(missing) && rich(p, 1);
        if (pair || drive || partial)
          ask("majesty", "Choose Majesty cost", "option", true, {
            pair,
            drive,
            ...(partial ? { missing } : {}),
            limit: token(p, c),
          });
      }
      if (k === 5004 && !rear && a.to === 1 && copy(p, c)) pay(2);
      if (
        k === 5006 &&
        (!p.personaSet || !rear) &&
        offense(s, i, a.boost, a.to) >= (p.personaSet ? 18 : 22) &&
        field.some((j) => j !== i && p.field[j]!.key === k)
      )
        pay(1, 0, { strong: offense(s, i, a.boost, a.to) >= 22 });
      if (k === 5007 && !rear && p.soul.length >= 6) pay();
      if (k === 6001 && !rear && p.soul.filter((x) => raizer(p, x)).length >= 4)
        pay();
      if (
        k === 6004 &&
        !rear &&
        (p.hand.length || (p.personaSet && field.some((j) => p.field[j]?.rest)))
      )
        pay();
      if (
        p.personaSet &&
        k === 5036 &&
        !rear &&
        a.to === 1 &&
        field.some((j) => p.field[j]?.rest) &&
        unused(p, token(p, c))
      )
        ask("skull", "Retire a Rested Ally · +5,000", "retire", true, {
          limit: token(p, c),
        });
      if (
        !q.personaSet &&
        a.to === 1 &&
        q.field[1]?.key === 5001 &&
        rich(q, 1)
      ) {
        const d = q.field[1]!,
          discard = copy(q, d),
          feed = allies(q).some((j) => duplicate(q, j));
        if ((discard || feed) && unused(q, token(q, d)))
          step(s, opp, d, "mandala", "Prevent 10K Power", "option", true, {
            discard,
            feed,
            limit: token(q, d),
          });
      }
      break;
    }
    case "hit": {
      if (!a || !u) return;
      const b = a.boost ? p.field[i + 3] : null;
      if (!p.personaSet && k === 5005 && !rear && copy(p, c)) pay(2);
      if (k === 5010 && (rear || hasAlly(k))) pay(rear ? 1 : 2);
      if (k === 5017) pay();
      if (!p.personaSet && k === 5027 && !rear) pay(3, 6);
      if (!p.personaSet && k === 5036 && field.some((j) => j !== i)) pay(3, 6);
      if ((k === 5056 && once(p, c)) || k === 6012) {
        if (p.damage.some((d) => !d.up))
          ask("refund", "Counter Flip", "counter");
        if (k === 5056 && all.some((j) => j !== i && p.field[j]?.key === k))
          draw(p);
      }
      if (
        k === 7009 &&
        rich(p, 0, 1) &&
        field.some((j) => j !== i) &&
        unused(p, token(p, c))
      )
        ask("ventBounce", "Vent 1", "vent", true, { limit: token(p, c) });
      if (b?.key === 5041 && once(p, b)) {
        draw(p);
        step(s, id, b, "discard", "Discard 1", "discard", false, {
          boosted: true,
        });
      }
      if (b?.key === 7025 && once(p, b)) {
        draw(p);
        if (!u.approvedData?.battleCall)
          step(s, id, b, "discard", "Discard 1", "discard");
      }
      if (a.to !== 1) return;
      for (const r of p.field)
        if (r?.key === 6035 && r.id !== c.id && once(p, r))
          grant(r, 3, r, "Another hit");
      if (k === 5009 && !rear && copy(p, c)) pay();
      if (b?.key === 5016 && unused(p, token(p, b)))
        step(s, id, b, "remove", "Move to Soul to search", "option", true, {
          limit: token(p, b),
        });
      if ([5022, 5026, 5043, 5049].includes(k) && rear)
        ask("gene", "Return this Ally to deck", "option", true);
      if (k === 5023) pay(rear ? 1 : 2);
      if (k === 5030 && unused(p, token(p, c)))
        ask("bounce", "Return another Ally", "bounce", true, {
          limit: token(p, c),
        });
      if ([5031, 5032].includes(k)) {
        peek(s, id, c);
        ask("search", "Choose Mandala Lord", "library", true, {
          list: p.deck.slice(-5).map((x) => x.id),
        });
      }
      if (k === 5063 || k === 5076) ask("power", "Choose a unit", "grant");
      for (const r of [u, b])
        if (r?.key === 6030 && r.id !== v.id)
          step(s, id, r, "remove", "Move to Soul to search", "option", true);
      if (k === 7001 && !rear) pay(2, 4);
      if (u.approvedData?.perle) {
        delete u.approvedData.perle;
        essence(s, id);
        draw(p);
      }
      if (k === 7005 && rear && p.soul.length)
        ask("ventBounce", "Vent 1", "vent", true);
      if (b?.key === 7013 && p.soul.length && unused(p, token(p, b)))
        step(s, id, b, "ventBounce", "Vent 1", "vent", true, {
          limit: token(p, b),
        });
      break;
    }
    case "miss":
      if (
        p.personaSet &&
        k === 5036 &&
        a?.approvedData?.skullGrade !== undefined
      )
        ask("enemy", "Retire an opposing Ally, then draw", "enemy", false, {
          maxGrade: a.approvedData.skullGrade,
        });
      if (a && i === 1 && grade(c) <= 2)
        for (const j of field)
          if (p.field[j]?.key === 6019 && unused(p, token(p, p.field[j]!))) {
            step(
              s,
              id,
              p.field[j]!,
              "standBoss",
              "Retire to Stand Persona",
              "option",
              true,
              { limit: token(p, p.field[j]!) },
            );
            break;
          }
      break;
    case "close":
      if (p.personaSet && a && i === 1) {
        if (k === 5005 && a.to === 1 && copy(p, c)) pay(2);
        if (k === 5027) pay(2, 2);
      }
      if (a && i === 1 && k === 7002 && a.to === 1 && unused(p, token(p, c))) {
        if (s.battles?.at(-1)?.outcome === "Hit") {
          if (copy(p, c)) pay();
        } else if (p.hand.length >= 3 && p.hand.some((h) => h.key === 7002))
          ask("discard", "Discard two to ride", "discard", true, {
            left: 2,
            limit: token(p, c),
          });
      }
      if (a?.boost && i === 1) {
        const b = p.field[4];
        if (b?.key === 5070 && p.hand.length && unused(p, token(p, b)))
          step(
            s,
            id,
            b,
            "feed",
            "Put a hand card into Soul",
            "handSoul",
            true,
            { limit: token(p, b) },
          );
      }
      break;
  }
}

function eligible(p: Player, e: Effect, x: Card) {
  const d = e.approved!,
    k = e.key;
  if (isOrder(x) || (d.list && !d.list.includes(x.id))) return false;
  switch (k) {
    case 5001:
      return p.personaSet
        ? /mandala lord/i.test(name(x))
        : name(x) === d.name || (d.alias && x.key === 5001);
    case 5002:
      return x.key === d.missing;
    case 5006:
    case 7002:
      return x.key === k;
    case 6001:
      return grade(x) <= 2 && raizer(p, x);
    case 7001:
      return !p.personaSet || !d.calledNames?.includes(name(x));
    case 5003:
      return grade(x) <= 2 && name(x).includes("Blaster");
    case 5012:
    case 5028:
    case 5029:
    case 5033:
      return x.key === k;
    case 5015:
      return x.key === 5014;
    case 5016:
      return name(x).includes("Blaster");
    case 5022:
      return (
        x.key === 5043 || (p.personaSet && !d.called?.length && grade(x) <= 1)
      );
    case 5049:
      return x.key === 5043;
    case 5026:
      return x.key === 5049;
    case 5043:
      return x.key === 5022;
    case 5031:
    case 5032:
      return x.key === 5001;
    case 5067:
      return x.key === 5004;
    case 5072:
      return x.key === 5005;
    case 6002:
      return p.personaSet
        ? [6027, 6028].includes(x.key)
        : name(x).includes("Arrester");
    case 6029:
    case 6030:
      return grade(x) === 3 && name(x).includes("Machining");
    case 7015:
      return [7011, 7002].includes(x.key);
    case 7021:
    case 7034:
      return grade(x) === 3;
    default:
      return true;
  }
}
function values(s: State, e: Effect): number[] {
  const p = s.players[e.seat],
    q = s.players[1 - e.seat],
    c = e.source!,
    k = e.key,
    d = e.approved!,
    i = p.field.findIndex((r) => r?.id === c.id);
  const own = allies(p),
    others = own.filter((j) => j !== i),
    units = all.filter((j) => p.field[j]),
    free = vacant(p);
  const indexes = (list: Card[], test: (x: Card) => boolean) =>
    list.flatMap((x, j) => (test(x) ? [j] : []));
  if (!unused(p, d.limit)) return [];
  switch (d.op) {
    case "arrester":
      return own.filter((j) => [6027, 6028].includes(p.field[j]!.key));
    case "reviveLow":
      return indexes(p.drop, (x) => grade(x) <= 1 && !isOrder(x));
    case "feed":
      if (k === 5005) return indexes(p.hand, (x) => x.key === 4);
      return p.hand.map((_, j) => j);
    case "kuramaEnd":
      return own.filter((j) => p.field[j]!.approvedData?.kurama);
    case "kurama":
      return own.filter(
        (j) =>
          j < 3 && p.field[j]!.rest && !d.names?.includes(name(p.field[j]!)),
      );
    case "copyKurama":
      return indexes(p.deck, (x) => name(x) === d.match);
    case "skull":
    case "tamerAlly":
      return own.filter((j) => p.field[j]?.rest);
    case "branch":
      return [
        ...(rich(p, 2) && (k !== 5008 || p.soul.length) ? [2] : []),
        ...(rich(p, 1, k === 5008 ? 2 : 1) &&
        (k !== 5003 || p.drop.some((x) => name(x).includes("Blaster")))
          ? [1]
          : []),
      ];
    case "majesty":
      return [
        ...(d.pair ? [0] : []),
        ...(d.drive ? [1] : []),
        ...(d.missing ? [2] : []),
      ];
    case "mandala":
      return [...(d.discard ? [0] : []), ...(d.feed ? [1] : [])];
    case "feedChoice":
      return [
        ...(p.hand.length ? [0] : []),
        ...((k === 5066 || !d.normal) &&
        p.drop.some((x) => grade(x) <= (k === 5064 ? 2 : 1))
          ? [1]
          : []),
      ];
    case "drop":
      return indexes(p.drop, (x) =>
        k === 5003
          ? name(x).includes("Blaster")
          : grade(x) <= (k === 5064 ? 2 : 1),
      );
    case "topSoul":
      return p.deck.slice(-2).map((_, j) => j);
    case "order":
      return (d.list as string[]).flatMap((id, j) =>
        p.deck.some((x) => x.id === id) ? [j] : [],
      );
    case "search":
      return indexes(p.deck, (x) => eligible(p, e, x));
    case "circle":
      return slots.filter(
        (j) =>
          !d.used?.includes(j) &&
          (![6021, 6023, 7003, 7016, 7018].includes(k) || !p.field[j]) &&
          (k !== 6021 || j >= 3) &&
          (!p.personaSet ||
            ((![5002, 5006, 5036, 6001, 6005].includes(k) || !p.field[j]) &&
              (k !== 5009 || d.zone !== "hand" || !p.field[j]) &&
              (![5006, 6002].includes(k) || j < 3))),
      );
    case "soulCall":
      return indexes(
        p.soul,
        (x) =>
          !isOrder(x) &&
          x.id !== d.exclude &&
          (k === 6003
            ? [32, 6020].includes(x.key)
            : k === 6004 && !d.paid
              ? chimera(x)
              : k === 6005
                ? name(x).includes("Machining")
                : k === 6021
                  ? grade(x) !== 2
                  : k === 6023
                    ? d.list.includes(x.id)
                    : true),
      );
    case "move":
      return (d.slot !== undefined ? [d.slot] : [3, 4, 5]).filter(
        (j) => !p.field[j] && i >= 0,
      );
    case "hand":
      return indexes(
        p.hand,
        (x) =>
          !isOrder(x) &&
          (!p.personaSet || k !== 7003 || !d.calledNames?.includes(name(x))) &&
          (k === 5009 ? grade(x) === 0 : k === 5014 ? x.key === 5015 : true),
      );
    case "ride":
      return indexes(p.hand, (x) =>
        p.personaSet
          ? x.key === 7002
          : grade(x) === 3 && name(x).includes("Riviere"),
      );
    case "discard":
      return indexes(p.hand, (x) =>
        d.copy
          ? name(x) === name(c)
          : k === 7002 && d.left
            ? p.hand.some((r) => r.id !== x.id && r.key === 7002)
            : true,
      );
    case "power":
      return units.filter((j) => {
        const r = p.field[j]!;
        if (d.used?.includes(j)) return false;
        switch (k) {
          case 5007:
            return (
              j !== 1 &&
              (!p.personaSet || !d.used?.some((l: number) => l % 3 === j % 3))
            );
          case 5009:
            return j !== 1 && grade(r) >= 1;
          case 5028:
            return j !== 1 && j !== i;
          case 7002:
          case 7027:
            return j !== 1;
          case 5048:
            return name(r) === d.name;
          case 5053:
            return grade(r) === 0;
          case 5057:
            return r.id !== d.boosted && name(r) === d.name;
          case 5075:
            return j !== 1 && r.approvedData?.stood;
          case 5076:
          case 6009:
          case 7019:
          case 7026:
            return j !== i;
          case 7004:
            return j !== 1 && r.key === 7005;
          case 7028:
            return j !== 1 && grade(r) === 2;
          default:
            return true;
        }
      });
    case "ready":
      return own.filter((j) => {
        const r = p.field[j]!;
        if (d.used?.includes(j)) return false;
        switch (k) {
          case 5006:
            return j !== i && r.key === 5006;
          case 5023:
            return i === 1 || grade(r) <= 1;
          case 6005:
            return r.rest && name(r).includes("Machining");
          case 6001:
            return j < 3 && raizer(p, r);
          case 6031:
            return j !== i && name(r).includes("Machining");
          case 5073:
            return j >= 3;
          default:
            return d.called?.includes(r.id);
        }
      });
    case "bouncer":
      return others.filter((j) => j % 3 === i % 3 && !p.field[j]!.rest);
    case "raizers":
      return own.filter((j) => raizer(p, p.field[j]!));
    case "mandalaSoul":
      return own.filter((j) => duplicate(p, j));
    case "blade":
      return own.filter((j) => p.field[j]!.key === d.key);
    case "returnAll":
    case "sacrifice":
    case "select":
      return own;
    case "otherSoul":
    case "retire":
      return others;
    case "bounce":
      return others.filter((j) =>
        k === 5060
          ? units.some((l) => j !== l && same(p.field[j]!, p.field[l]!))
          : k === 7028
            ? grade(p.field[j]!) === 0
            : k === 7010
              ? !info(p.field[j]!).trigger
              : true,
      );
    case "enemy":
      return allies(q).filter(
        (j) =>
          !protectedAlly(q, j) &&
          grade(q.field[j]!) <= (d.maxGrade ?? 1) &&
          !(q.field[j]!.key === 6011 && q.hand.length >= 4),
      );
  }
  switch (e.mode) {
    case "peek":
      return [0, 1];
    case "flip":
    case "counter":
      return p.damage.flatMap((x, j) =>
        x.up === (e.mode === "flip") ? [j] : [],
      );
    case "vent":
      return p.soul.map((_, j) => j);
    case "handSoul":
    case "return":
    case "discard":
      return p.hand.map((_, j) => j);
    default:
      return d.options?.map((_: string, j: number) => j) ?? [1];
  }
}
export function choices(s: State, e: Effect): Move[] {
  const result: Move[] = values(s, e).map((value) => ({ kind: "pick", value }));
  if (e.optional || !result.length) result.push({ kind: "skip" });
  return result;
}
export function label(e: Effect, i: number, p: Player): string | undefined {
  const d = e.approved!;
  switch (d.op) {
    case "branch":
      return i === 2
        ? "Flip 2 · Call"
        : "Flip 1 & Vent 1 · " +
            (e.key === 5003 ? "Recover from Drop" : "Call");
    case "mandala":
      return i
        ? "Flip 1 & put duplicate Ally into Soul"
        : "Flip 1 & discard Mandala Lord";
    case "viewTop":
      return p.deck.length ? name(p.deck.at(-1)!) : "No card";
    case "majesty":
      if (i === 2) return "Flip 1 & put the missing Blaster into Soul · +5,000";
      return i
        ? "Flip 2 & discard · Drive +1"
        : "Move both Blasters to Soul · +10,000";
    case "feedChoice":
      return i ? "Choose from Drop" : "Choose from hand";
    case "drop":
      return name(p.drop[i]) + " · Drop " + (i + 1);
    case "topSoul":
      return name(p.deck.at(-1 - i)!);
    case "order":
      return name(p.deck.find((x) => x.id === d.list[i])!);
    default:
      return d.options?.[i] ?? d.label;
  }
}
export function resolve(s: State, e: Effect, n?: number) {
  const id = e.seat,
    p = s.players[id],
    opp = id === 1 ? 0 : 1,
    q = s.players[opp],
    k = e.key,
    c = e.source!,
    d = e.approved!,
    a = s.attack;
  const i = p.field.findIndex((r) => r?.id === c.id),
    u = p.field[i],
    v = p.field[1]!,
    j = n!,
    r = p.field[j];
  const next = (
    op: string,
    label: string,
    mode: Mode = "option",
    optional = false,
    data: Record<string, unknown> = {},
    count = 1,
  ) => {
    const child: Effect = {
      ...e,
      approved: { ...d, op, label, limit: undefined, ...data },
      remaining: count,
      mode,
      optional,
    };
    s.steps.unshift(child);
  };
  const buff = (x: number) => {
    if (u) grant(u, x, c, "Skill");
  };
  const attack = (x: number) => {
    if (a) a.attackBonus = (a.attackBonus ?? 0) + x;
  };
  const mix = () => {
    s.seed = shuffle(p.deck, s.seed);
  };
  const choose = (op: string, times = 1, opt = false) =>
    next(
      op,
      op === "power" ? "Choose a unit" : "Stand an Ally",
      op === "power" ? "grant" : "stand",
      opt,
      { used: [], times },
    );
  const refund = () => {
    if (p.damage.some((x) => !x.up)) next("refund", "Counter Flip", "counter");
  };
  const lookup = (top?: number) => {
    if (top === 0) return;
    if (top) peek(s, id, c);
    next(
      "search",
      top ? "Look at top " + top : "Search deck",
      "library",
      true,
      { list: top ? p.deck.slice(-top).map((x) => x.id) : undefined },
    );
  };
  const finishSearch = () => {
    if ([5031, 5032, 6035].includes(k)) {
      if (d.list?.some((x: string) => p.deck.some((h) => x === h.id)))
        next("order", "Choose next card for bottom");
    } else mix();
    const called: string[] = d.called ?? [];
    if (p.personaSet && k === 5028 && !called.length) choose("power");
    if (p.personaSet && k === 5009 && d.calledZero) choose("power");
    if (k === 5009)
      for (const l of allies(p))
        if (grade(p.field[l]!) === 0) grant(p.field[l]!, 3, c, "Grade 0");
    if (k === 6029 && p.soul.some((x) => name(x).includes("Machining")))
      buff(3);
    if (
      k === 7001 &&
      (p.personaSet
        ? u?.approvedData?.pacifica
        : allies(p).some((x) => name(p.field[x]!).includes("Pacifica")))
    )
      for (const x of p.field)
        if (x && called.includes(x.id)) grant(x, 5, c, "Pacifica");
    if (
      called.length &&
      ((k === 5022 && called.length === 2) || [5043, 5049].includes(k)) &&
      rich(p, 1)
    )
      next("revive", "Flip to Stand", "flip", true);
    if (called.length && k === 5026 && p.soul.length)
      next("revive", "Vent to Stand", "vent", true);
  };
  const finishReturn = () => {
    if (p.personaSet && u && d.count) {
      delete meta(u).lenaReturning;
      if (s.active === id && once(p, u))
        grant(u, d.count >= 3 ? 10 : 5, c, "Allies returned");
    }
    if (d.count >= 3) next("hand", "Call from hand", "handCall", true);
  };
  const land = (
    zone: "hand" | "soul" | "deck" | "drop",
    index: number,
    slot: number,
  ) => {
    if (index < 0) return;
    const x = p[zone].splice(index, 1)[0];
    place(s, p, x, slot, zone);
    const unit = p.field[slot];
    if (!unit || unit.id !== x.id) return;
    (d.called ??= []).push(x.id);
    (d.used ??= []).push(slot);
    if (p.personaSet) {
      (d.calledNames ??= []).push(name(x));
      if (k === 5009) {
        if (zone === "hand") {
          draw(p);
          return;
        }
        if (grade(x) === 0) d.calledZero = true;
      }
      if (k === 5036) unit.rest = true;
      if (k === 7003) {
        if (d.called.length < 2)
          next("hand", "Call a different unit", "handCall", true);
        else draw(p);
        return;
      }
      if (
        k === 7016 &&
        new Set(p.field.filter(Boolean).map((y) => name(y!))).size ===
          allies(p).length + 1
      )
        draw(p);
    }
    if (
      (k === 5008 && p.soul.length >= 8) ||
      (k === 6004 && d.paid && chimera(x)) ||
      (k === 7016 &&
        new Set(p.field.filter(Boolean).map((y) => name(y!))).size ===
          allies(p).length + 1)
    )
      grant(unit, 5, c, "Called");
    if (k === 5028 || k === 5035 || (k === 7018 && name(x) !== d.returned))
      grant(unit, 3, c, "Called");
    if (k === 5029) buff(3);
    if ([5012, 5028, 5033].includes(k)) unit.bottomAtEnd = true;
    if (k === 5034) unit.handAtEnd = true;
    if (k === 5014) draw(p);
    if (
      k === 5045 &&
      allies(p).filter((l) => grade(p.field[l]!) === 0).length >= 2
    )
      buff(5);
    if ([5022, 5026, 5043, 5049, 6005, 6031, 7022].includes(k))
      unit.rest = true;
    if (k === 6005 && i === 1) buff(info(x).power);
    if (
      [5022, 5009, 7001].includes(k) &&
      d.called.length < 2 &&
      !(k === 5022 && x.key !== 5043)
    )
      next("search", "Call a second unit", "library", true);
    else if (
      k === 6005 &&
      d.called.length < 2 &&
      (!p.personaSet || vacant(p).length)
    )
      next("soulCall", "Call another Machining", "soulPick", true);
    else if (zone === "deck" && ![5035, 5045].includes(k)) finishSearch();
  };
  if (n === undefined) {
    if (d.op === "rideTax") {
      s.rideLocked = true;
      if (q.personaSet)
        step(
          s,
          opp,
          c,
          "arrester",
          "Return an Arrester to hand",
          "bounce",
          true,
        );
    }
    if (d.op === "hand" && k === 7003 && p.personaSet) draw(p);
    if (d.op === "raizers" && p.personaSet && d.count >= 2) lookup(5);
    if (d.op === "kurama" || d.op === "copyKurama") {
      if (d.op === "copyKurama" && d.names.length < 2)
        next(
          "kurama",
          "Choose another differently named Rested front Ally",
          "grant",
          true,
        );
      else mix();
    }
    if (d.op === "zenon" && p.deck.length) p.drop.push(p.deck.pop()!);
    if (d.op === "search") {
      if (k === 7015) draw(p);
      if ([5031, 5032].includes(k)) grant(v, 3, c, "No card taken");
      finishSearch();
    }
    if (d.op === "returnAll") finishReturn();
    return;
  }
  mark(p, d.limit);
  if (e.mode === "flip" || e.mode === "counter")
    p.damage[j].up = e.mode === "counter";
  if (e.mode === "vent") p.drop.push(...p.soul.splice(j, 1));
  if (e.remaining > 1) {
    next(d.op, d.label, e.mode, false, {}, e.remaining - 1);
    return;
  }
  if (d.op === "pay" && d.vent) {
    next("pay", "Vent", "vent", false, { vent: 0 }, d.vent);
    return;
  }
  switch (d.op) {
    case "charge":
      essence(s, id);
      break;
    case "viewTop":
      break;
    case "arrester":
      withdraw(s, id, j, "hand");
      break;
    case "kuramaEnd":
      withdraw(s, id, j, "bottom");
      for (const l of allies(p))
        if (p.field[l]?.approvedData?.kurama) withdraw(s, id, l, "bottom");
      break;
    case "kurama":
      next("copyKurama", "Reveal a copy of " + name(r!), "library", true, {
        slot: j,
        match: name(r!),
        names: [...(d.names ?? []), name(r!)],
      });
      break;
    case "copyKurama": {
      const x = p.deck.splice(j, 1)[0];
      recordReveal(s, id, k, x.key);
      withdraw(s, id, d.slot, "bottom");
      place(s, p, x, d.slot, "deck");
      const copy = p.field[d.slot]!;
      if (copy?.id === x.id) {
        grant(copy, 3, c, "Kurama Lord");
        copy.bottomAtEnd = true;
        meta(copy).kurama = true;
      }
      if (
        d.names.length < 2 &&
        allies(p).some(
          (l) =>
            l < 3 && p.field[l]!.rest && !d.names.includes(name(p.field[l]!)),
        )
      )
        next(
          "kurama",
          "Choose another differently named Rested front Ally",
          "grant",
          true,
        );
      else mix();
      break;
    }
    case "skull":
      if (a && r) {
        (a.approvedData ??= {}).skullGrade = grade(r);
        costRetire(s, id, j, c);
        attack(5);
      }
      break;
    case "tamerCost":
      if (j) next("tamerAlly", "Put a Rested Ally into Soul", "sacrifice");
      else next("feed", "Put a card in Soul", "handSoul");
      break;
    case "tamerAlly":
      withdraw(s, id, j, "soul");
      next("soulCall", "Call from Soul", "soulPick", true, {
        paid: true,
        exclude: r!.id,
      });
      break;
    case "diptera":
      if (j)
        next("power", "One Ally · +10,000 and Critical +1", "grant", false, {
          concentrated: true,
        });
      else choose("power", 2, true);
      break;
    case "pacifica":
      if (j && u) {
        meta(u).pacifica = true;
        recordReveal(s, id, k, k);
      }
      p.deck.unshift(p.hand.splice(d.index, 1)[0]);
      buff(5);
      break;
    case "pay":
      switch (k) {
        case 5001:
          if (p.personaSet)
            next(
              "search",
              "Reveal a Mandala Lord and add it to hand",
              "library",
            );
          else if (d.feedBranch)
            next("mandalaSoul", "Put a duplicate in Soul", "sacrifice");
          else if (d.discardBranch)
            next("discard", "Discard Mandala Lord", "discard", false, {
              copy: true,
            });
          else next("select", "Choose an Ally to copy", "grant");
          break;
        case 5002:
          if (d.recruit)
            next("discard", "Discard to call the missing Blaster", "discard");
          else if (d.missing && d.partial)
            next(
              "blade",
              "Put the missing Blaster into Soul",
              "sacrifice",
              false,
              { key: d.missing },
            );
          else next("discard", "Discard to add drive", "discard");
          break;
        case 5003:
          if (d.mixed) next("drop", "Recover Blaster from Drop");
          else lookup();
          break;
        case 5004:
        case 5005:
        case 5009:
        case 7002:
          next("discard", "Discard matching card", "discard", false, {
            copy: true,
          });
          break;
        case 5006:
        case 6001:
          choose("ready");
          break;
        case 5007:
          if (p.personaSet && p.soul.length >= 10)
            next("diptera", "Choose your bonus", "option", false, {
              options: [
                "Up to two different columns · +5,000",
                "One Ally · +10,000/Critical +1",
              ],
            });
          else choose("power", 2, true);
          break;
        case 5008:
          next("soulCall", "Call a unit", "soulPick");
          break;
        case 5010:
          draw(p, i === 1 ? 2 : 1);
          break;
        case 5017:
          draw(p);
          if (p.approvedData?.retired)
            next("discard", "Discard to draw", "discard", true);
          break;
        case 5023:
          choose("ready", i === 1 ? 2 : 1, i === 1);
          break;
        case 5027:
          if (p.personaSet) {
            next("kurama", "Choose a Rested front row Ally", "grant", true);
            break;
          }
          for (const l of all) stand(s, id, l);
          if (u) u.singleDrive = true;
          break;
        case 5036:
        case 5067:
        case 5072: {
          const reduced =
            (k === 5067 && v.key === 4001) || (k === 5072 && v.key === 4);
          if (k !== 5036 && u) costRetire(s, id, i, c);
          if (reduced) lookup();
          else next("retire", "Retire another Ally", "retire");
          break;
        }
        case 5047:
          buff(5);
          if (allies(p).filter((l) => grade(p.field[l]!) === 0).length >= 2)
            refund();
          break;
        case 5074:
          stand(s, id, i);
          buff(3);
          break;
        case 6004:
          if (p.personaSet && allies(p).some((l) => p.field[l]?.rest)) {
            if (p.hand.length)
              next("tamerCost", "Put a card into Soul", "option", false, {
                options: ["From hand", "Rested Ally"],
              });
            else next("tamerAlly", "Put a Rested Ally into Soul", "sacrifice");
          } else next("feed", "Put a card in Soul", "handSoul");
          break;
        case 6005:
          next("feed", "Put a hand card into Soul", "handSoul");
          break;
        case 6029:
          lookup(5);
          break;
        case 6035:
          lookup(grade(v));
          break;
        case 7001:
          lookup();
          break;
        case 7006:
        case 7017: {
          const x = essence(s, id);
          draw(p);
          if (k === 7017 && x && grade(x) === 3) choose("power");
          break;
        }
        case 7034:
          if (u) withdraw(s, id, i, "soul");
          lookup(5);
          break;
        default:
          lookup();
      }
      break;
    case "branch":
    case "mandala":
    case "majesty":
      if (d.op === "majesty" && !j)
        next("blade", "Put Blaster Blade into Soul", "sacrifice", false, {
          key: 2,
        });
      else
        next(
          "pay",
          "Flip",
          "flip",
          false,
          {
            vent: d.op === "branch" && j === 1 ? 1 : 0,
            mixed: j === 1,
            partial: j === 2,
            feedBranch: j === 1,
            discardBranch: j === 0,
          },
          d.op === "majesty" ? (j === 2 ? 1 : 2) : d.op === "mandala" ? 1 : j,
        );
      break;
    case "mandalaSoul":
      withdraw(s, id, j, "soul");
      attack(-10);
      break;
    case "blade":
      withdraw(s, id, j, "soul");
      if (d.partial) attack(5);
      else if (d.key === 2)
        next("blade", "Put Blaster Dark into Soul", "sacrifice", false, {
          key: 4024,
        });
      else attack(10);
      break;
    case "select":
      next("search", "Search for same name", "library", true, {
        name: name(r!),
        alias: r?.approvedData?.mandala,
      });
      break;
    case "feedChoice":
      if (j) next("drop", "Choose from Drop");
      else next("feed", "Choose from hand", "handSoul");
      break;
    case "drop": {
      const x = p.drop.splice(j, 1)[0];
      if (k === 5003) p.hand.push(x);
      else {
        p.soul.push(x);
        approvedHook(s, "soul", id, -1, x);
        if (k === 5064) draw(p);
        else buff(3);
      }
      break;
    }
    case "feed": {
      const x = p.hand.splice(j, 1)[0];
      p.soul.push(x);
      approvedHook(s, "soul", id, -1, x);
      if (k === 6005) choose("ready", 2, true);
      if (k === 5005 || k === 5007) draw(p);
      if ((k === 5070 && grade(x) === 3) || [5064, 5081].includes(k)) draw(p);
      if (k === 5081 && name(x).includes("Beast Tamer")) buff(3);
      if (k === 6004 || k === 6023)
        next("soulCall", "Call from Soul", "soulPick", k === 6004, {
          paid: true,
        });
      break;
    }
    case "discard":
    case "rideTax": {
      const x = p.hand.splice(j, 1)[0];
      p.drop.push(x);
      approvedHook(s, "discard", id, -1, x, c);
      if (k === 5001) attack(-10);
      if (d.recruit || k === 5006) lookup();
      else if (k === 5002 && a) a.drive++;
      if (k === 5004 && a) {
        attack(10);
        (a.approvedData ??= {}).critical = (a.approvedData.critical ?? 0) + 1;
        if (p.personaSet && has(p, 4001)) a.drive++;
        else if (has(p, 4001) && allies(p).length)
          next("retire", "Retire an Ally", "retire", true);
      }
      if (k === 5005 && u) {
        stand(s, id, i);
        if (!p.personaSet) u.singleDrive = true;
        if (has(p, 4)) {
          buff(5);
          if (p.personaSet) u.critical++;
        }
      }
      if (k === 5009 || k === 7021) lookup(5);
      if (k === 5017) draw(p);
      if (k === 5041 && !d.boosted) grant(v, 5, c, "Discard");
      if (k === 5048)
        next("power", "Choose same name", "grant", false, { name: name(x) });
      if (k === 7002) {
        if (d.left === 2)
          next("discard", "Discard another card", "discard", false, {
            left: 1,
          });
        else if (d.left) next("ride", "Ride Riviere", "handCall");
        else choose("power", 3, true);
      }
      break;
    }
    case "ride": {
      const x = p.hand.splice(j, 1)[0];
      ride(s, p, x, true);
      p.field[1]!.singleDrive = true;
      break;
    }
    case "retire": {
      costRetire(s, id, j, c);
      if (k === 5004)
        step(s, opp, c, "sacrifice", "Choose an Ally to retire", "retire");
      else if (k === 5036) {
        for (const l of allies(q))
          if (q.field[l]!.key !== 6011 || q.hand.length < 4) retire(s, q, l);
      } else if (k === 6015) buff(grade(r!) >= 2 ? 10 : 5);
      else lookup();
      break;
    }
    case "sacrifice":
    case "enemy":
      if (k === 5036 && p.personaSet) meta(q).skullVictim = q.field[j]!.id;
      retire(s, d.op === "enemy" ? q : p, j);
      break;
    case "raizers":
      withdraw(s, id, j, "soul");
      if (p.personaSet) d.count = (d.count ?? 0) + 1;
      if (allies(p).some((l) => raizer(p, p.field[l]!)))
        next("raizers", d.label, "sacrifice", true);
      else if (p.personaSet && d.count >= 2) lookup(5);
      break;
    case "otherSoul":
      withdraw(s, id, j, "soul");
      if (k === 6021) next("soulCall", "Call to open back row", "soulPick");
      break;
    case "reviveLow":
    case "hand":
    case "soulCall":
    case "search": {
      const zone =
        d.op === "reviveLow"
          ? "drop"
          : d.op === "hand"
            ? "hand"
            : d.op === "soulCall"
              ? "soul"
              : "deck";
      const x = p[zone][j];
      if (
        (p.personaSet && (k === 5001 || k === 7002)) ||
        [5016, 5031, 5032, 5067, 5072, 6029, 6030, 7015, 7021, 7034].includes(k)
      ) {
        recordReveal(s, id, k, x.key);
        p.hand.push(p.deck.splice(j, 1)[0]);
        finishSearch();
      } else if (k === 5014) land(zone, j, i + 3);
      else if (k === 5015) land(zone, j, i - 3);
      else if (k === 6003) land(zone, j, i + 3);
      else
        next("circle", "Choose an Ally circle", "circle", false, {
          chosen: x.id,
          zone,
        });
      break;
    }
    case "circle": {
      const zone = d.zone as "hand" | "soul" | "deck";
      land(
        zone,
        p[zone].findIndex((x) => x.id === d.chosen),
        j,
      );
      break;
    }
    case "starter":
      land(
        "soul",
        p.soul.findIndex((x) => x.id === c.id),
        j,
      );
      break;
    case "order": {
      const list = (d.list as string[]).filter((x) => x !== d.list[j]);
      const index = p.deck.findIndex((x) => x.id === d.list[j]);
      p.deck.unshift(p.deck.splice(index, 1)[0]);
      if (list.some((x) => p.deck.some((h) => h.id === x)))
        next("order", d.label, "option", false, { list });
      break;
    }
    case "power": {
      let amount = 3;
      if (k === 6016 || k === 6026) {
        r!.backAttack = true;
        meta(r!).columnOnly = k === 6016;
        if (k === 6016 && face(p) <= 1) refund();
        if (k === 6016 || allies(p).length < 4) break;
      }
      if (
        [5053, 5055, 7002, 7004, 7028].includes(k) ||
        (k === 5007 && (p.personaSet || p.soul.length >= 10)) ||
        (k === 5009 && p.personaSet) ||
        (k === 5065 && name(r!).includes("Blaster")) ||
        (k === 5076 && j === 1) ||
        (k === 6009 && power(s, id, j) >= 14) ||
        (k === 7019 && p.approvedData?.bounced)
      )
        amount = 5;
      if (d.concentrated) {
        amount = 10;
        r!.critical++;
      }
      grant(r!, amount, c, "Skill");
      if (k === 7004) meta(r!).perle = true;
      if (d.times > 1)
        next("power", d.label, "grant", true, {
          used: [...d.used, j],
          times: d.times - 1,
        });
      break;
    }
    case "ready":
      stand(s, id, j);
      if (k === 5006 && (!p.personaSet || d.strong)) grant(r!, 5, c, "Stand");
      if (
        p.personaSet &&
        j < 3 &&
        ((k === 5006 && d.strong) ||
          (k === 6001 &&
            new Set(p.soul.filter((x) => raizer(p, x)).map(name)).size >= 3))
      )
        stand(s, id, j + 3);
      if (k === 6005 && d.used.length === 1) draw(p);
      if (d.times > 1)
        next("ready", d.label, "stand", true, {
          used: [...d.used, j],
          times: d.times - 1,
        });
      break;
    case "revive":
    case "backStand":
      choose("ready");
      break;
    case "bounce":
    case "returnAll":
      if (k === 7003 && p.personaSet && u) meta(u).lenaReturning = true;
      withdraw(s, id, j, "hand");
      if (k === 5030 || k === 7010) {
        draw(p);
        next("discard", "Discard one", "discard");
      }
      if (k === 7014 && grade(r!) >= 2) grant(v, 3, c, "Returned grade 2+");
      if (k === 7013) next("move", "Move to open back row", "circle", true);
      if (k === 7028) choose("power");
      if (k === 7003) {
        d.count = (d.count ?? 0) + 1;
        if (allies(p).length) next("returnAll", d.label, "bounce", true);
        else finishReturn();
      }
      if (k === 7016 || k === 7018)
        next("hand", "Call from hand", "handCall", true, {
          returned: name(r!),
        });
      break;
    case "ventBounce":
      next("bounce", "Choose another Ally", "bounce");
      break;
    case "move":
      if (u) {
        p.field[j] = u;
        p.field[i] = null;
      }
      break;
    case "king":
      next("retire", "Retire another Ally", "retire");
      break;
    case "alias":
      if (u) meta(u).mandala = true;
      break;
    case "aermo":
      stand(s, id, i);
      break;
    case "boost":
      attack(5);
      break;
    case "bouncer":
      rest(s, id, i);
      rest(s, id, j);
      draw(p);
      break;
    case "remove":
      if (u) {
        withdraw(s, id, i, "soul");
        lookup();
      }
      break;
    case "gene":
      if (u) {
        returnToDeck(p, i);
        lookup();
      }
      break;
    case "burn":
      next("enemy", "Retire grade 1 or lower", "enemy");
      break;
    case "standBoss":
      if (u) {
        costRetire(s, id, i, c);
        stand(s, id, 1);
        grant(v, 3, c, "Stand");
      }
      break;
    case "zenon": {
      const x = p.deck.pop()!;
      ride(s, p, x);
      grant(p.field[1]!, 3, c, "Zenon");
      break;
    }
    case "peek":
      if (j) p.deck.unshift(p.deck.pop()!);
      if (k === 6006) {
        draw(p);
        next("otherSoul", "Put an Ally in Soul", "sacrifice", true);
      }
      break;
    case "replaceEssence":
      if (j) {
        peek(s, id, c);
        next("topSoul", "Choose one for Soul");
      } else essence(s, id);
      break;
    case "topSoul": {
      const x = p.deck.splice(-1 - j, 1)[0];
      p.soul.push(x);
      approvedHook(s, "soul", id, -1, x);
      if (p.deck.length && d.two !== false) p.deck.unshift(p.deck.pop()!);
      break;
    }
    case "ridden":
      if (j) next("starter", "Call as Rest", "circle");
      else draw(p);
      break;
    case "bottom":
      if (k === 7001 && p.personaSet && p.hand[j].key === 7001) {
        next(
          "pacifica",
          "Reveal Pacifica as it goes to the bottom?",
          "option",
          false,
          { index: j, options: ["Keep private", "Reveal Pacifica"] },
        );
        break;
      }
      p.deck.unshift(p.hand.splice(j, 1)[0]);
      if (k === 7001) buff(5);
      break;
    case "caravel":
      draw(p);
      break;
    case "duet":
      for (const seat of [id, opp] as const)
        if (s.players[seat].hand.length) {
          step(s, seat, c, "hand", "Call as Rest", "handCall", true);
          s.steps.unshift(s.steps.pop()!);
        }
      break;
    case "refund":
      break;
    default:
      throw Error("Unknown approved operation " + d.op);
  }
}
