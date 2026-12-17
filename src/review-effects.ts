import {approvedHook} from "./approved";
import { info, type Card } from "./cards";
import { grant, power } from "./battle";
import { retire, canFlip, type Mode, type Effect } from "./bt01";
import { observeStand } from "./expansions";
import type { Player, State, Move, SkillMove, Unit } from "./game";

export type ReviewOp =
  | "blade"
  | "bladeMixed"
  | "bladeFlip"
  | "bladeTarget"
  | "nehalem"
  | "overlord"
  | "ignite"
  | "matchPower"
  | "alephVent"
  | "refund"
  | "insight"
  | "cocoa"
  | "asura"
  | "asuraPower"
  | "loh"
  | "lohOne"
  | "lohAll"
  | "vortex"
  | "extraVent"
  | "extraRetire"
  | "libraMiss"
  | "draw"
  | "mocha"
  | "mochaPick";
const allies = [0, 2, 3, 4, 5];
const trio = [14, 48, 24];
const draw = (p: Player, count = 1) => {
  for (let j = 0; j < count && p.deck.length; j++) p.hand.push(p.deck.pop()!);
};
const used = (p: Player, c: Card) =>
  c.id +
  "/" +
  info(c).skills.find(
    (a) =>
      a.timing === "AUTO" &&
      a.limit === "copy-turn" &&
      (c.key !== 25 ||
        a.zone === (p.field[1]?.id === c.id ? "Persona" : "Ally")),
  )!.id;
const unused = (p: Player, c: Card) => !p.usedSkills?.includes(used(p, c));
function remember(p: Player, c: Card) {
  (p.usedSkills ??= []).push(used(p, c));
}
function effect(
  s: State,
  c: Card,
  review: ReviewOp,
  mode: Mode,
  optional = false,
  remaining = 1,
): Effect {
  return {
    kind: "effect",
    seat: s.active,
    key: c.key,
    source: { id: c.id, key: c.key },
    review,
    mode,
    optional,
    remaining,
  };
}
export function reviewLabel(e: Effect, value: number, p: Player) {
  switch (e.review) {
    case "blade":
      return value === 1 ? "Flip 1 & Vent 1" : "Flip 2";
    case "loh":
      return value === 1
        ? "Flip 2 & Vent 4 · Retire one"
        : "Flip 4 & Vent 8 · Retire all";
    case "mochaPick":
      return "Take " + info(p.deck.at(-1 - value)!).name;
    case "matchPower":
      return "Match Persona Power";
    default:
      return "Use skill";
  }
}
export function reviewPlacement(
  s: State,
  slot: number,
  previous?: Card,
): Effect[] {
  const p = s.players[s.active],
    q = s.players[1 - s.active],
    u = p.field[slot]!;
  const batch: Effect[] = [];
  if (previous?.key === 18 && p.soul.length && p.deck.length)
    batch.push(effect(s, previous, "mocha", "vent", true));
  if (
    u.key === 2 &&
    allies.some((i) => q.field[i]) &&
    canFlip(p, 1) &&
    (p.soul.length || canFlip(p, 2))
  )
    batch.push(effect(s, u, "blade", "option", true));
  if (u.key === 7 && p.deck.length) batch.push(effect(s, u, "cocoa", "peek"));
  if (u.key === 20) grant(u, 5, u, "On placement");
  if (u.key === 22 && slot !== 1 && canFlip(p, 1) && q.field[(slot % 3) + 3])
    batch.push({
      ...effect(s, u, "nehalem", "flip", true),
      used: [(slot % 3) + 3],
    });
  return batch;
}
export function reviewMain(s: State, m: SkillMove, u: Unit): boolean {
  const p = s.players[s.active];
  switch (m.effect) {
    case "bladeCall":
      s.steps.unshift({ kind: "find", search: "bladeCall" });
      break;
    case "insight":
      p.soul.push(p.deck.pop()!);
      approvedHook(s,"essence",s.active,-1,p.soul.at(-1)!);
      s.log.push("CEO Amaterasu · Essence 1.");
      if (p.deck.length) s.steps.unshift(effect(s, u, "insight", "peek"));
      break;
    case "ignite":
      s.steps.unshift(effect(s, u, "ignite", "vent"));
      break;
    case "focus":
      for (const target of p.field)
        if (target && (target === u || target.key === 2))
          grant(target, 5, u, "Focus");
      if (p.soul.some((c) => c.key === 2)) u.critical++;
      break;
    case "fury":
      grant(u, 5, u, "Fury");
      u.critical++;
      u.extraDrive = true;
      if (trio.every((k) => p.soul.some((c) => c.key === k)))
        s.steps.unshift(effect(s, u, "alephVent", "vent", true, 3));
      break;
    case "supply":
    case "ascend":
      p.soul.push({ key: u.key, id: u.id });
      p.drop.push(...(u.under ?? []));
      p.field[m.slot] = null;
      approvedHook(s,"soul",s.active,m.slot,u);
      if (m.effect === "supply") draw(p);
      else
        s.steps.unshift({
          kind: "material",
          keys: [3, 46],
          search: "bladeRide",
          origin: { key: u.key, id: u.id },
        });
      break;
    case "vortex":
      s.steps.unshift(effect(s, u, "vortex", "vent", false, 2));
      break;
    default:
      return false;
  }
  return true;
}
export function reviewAttack(s: State) {
  const p = s.players[s.active],
    a = s.attack!,
    u = p.field[a.from]!,
    boss = p.field[1]!;
  if (
    a.from !== 1 &&
    boss.key === 5 &&
    info(u).name.includes("Embodiment") &&
    unused(p, boss)
  )
    s.steps.push(effect(s, boss, "matchPower", "option", true));
}
export function reviewHit(s: State) {
  const p = s.players[s.active],
    a = s.attack!,
    u = p.field[a.from]!;
  if (![4, 9, 25].includes(u.key) || !unused(p, u)) return;
  if (u.key === 4 && canFlip(p, 2) && p.hand.length >= 2)
    s.steps.push(effect(s, u, "overlord", "flip", true, 2));
  if (u.key === 9 && canFlip(p, 2) && p.soul.length >= 4)
    s.steps.push(effect(s, u, "loh", "option", true));
  if (u.key === 25 && canFlip(p, a.from === 1 ? 2 : 1))
    s.steps.push(effect(s, u, "draw", "flip", true, a.from === 1 ? 2 : 1));
}
export function reviewClose(s: State) {
  const p = s.players[s.active],
    a = s.attack!,
    u = p.field[a.from];
  if (u?.key !== 17 || !unused(p, u) || !canFlip(p, 1)) return;
  const hit =
    s.battles?.at(-1)?.outcome !== "Blocked" &&
    s.battles?.at(-1)?.outcome !== "Perfect guard";
  if (hit || (a.to === 1 && a.boost))
    s.steps.push(effect(s, u, hit ? "draw" : "libraMiss", "flip", true));
}
export function reviewDrive(s: State) {
  const p = s.players[s.active],
    grade = info(s.check!).grade;
  if (!allies.some((i) => p.field[i])) return;
  if (grade === 2) s.steps.push(effect(s, p.field[1]!, "asura", "stand"));
  if (grade === 3 && canFlip(p, 1))
    s.steps.push(effect(s, p.field[1]!, "asuraPower", "flip", true));
}
export function lookBonus(p: Player) {
  if (!p.roundTwo) return;
  for (const u of p.field)
    if (u?.key === 26 && unused(p, u)) {
      remember(p, u);
      grant(u, 3, u, "Looked at deck top");
    }
}
export function reviewChoices(s: State, e: Effect): Move[] {
  const p = s.players[e.seat],
    q = s.players[1 - e.seat];
  const choices: Move[] = [];
  const add = (value: number) => choices.push({ kind: "pick", value });
  switch (e.mode) {
    case "option":
      if (e.review === "blade") {
        if (p.soul.length && canFlip(p, 1)) add(1);
        if (canFlip(p, 2)) add(2);
      } else if (e.review === "loh") {
        if (p.soul.length >= 4 && canFlip(p, 2)) add(1);
        if (p.soul.length >= 8 && canFlip(p, 4)) add(2);
      } else if (e.review === "mochaPick") {
        if (p.deck.length) add(0);
        if (p.deck.length >= 2) add(1);
      } else add(1);
      break;
    case "flip":
      if (
        canFlip(p, e.remaining) &&
        (e.review !== "overlord" || p.hand.length >= 2)
      )
        p.damage.forEach((d, i) => {
          if (d.up) add(i);
        });
      break;
    case "counter":
      p.damage.forEach((d, i) => {
        if (!d.up) add(i);
      });
      break;
    case "vent":
      if (p.soul.length >= e.remaining)
        p.soul.forEach((c, i) => {
          if (e.review !== "alephVent" || c.key === trio[3 - e.remaining])
            add(i);
        });
      break;
    case "discard":
      p.hand.forEach((_, i) => add(i));
      break;
    case "peek":
      if (p.deck.length) {
        add(0);
        add(1);
      }
      break;
    case "enemy":
      allies.forEach((i) => {
        if (q.field[i]) add(i);
      });
      break;
    case "grant":
      p.field.forEach((u, i) => {
        if (u) add(i);
      });
      break;
    case "stand":
      allies.forEach((i) => {
        if (p.field[i]) add(i);
      });
      break;
    default:
      throw new Error("Unsupported reviewed choice");
  }
  if (e.optional || !choices.length) choices.push({ kind: "skip" });
  return choices;
}
export function resolveReview(s: State, e: Effect, i?: number) {
  if (i === undefined) return;
  const p = s.players[e.seat],
    q = s.players[1 - e.seat],
    c = e.source!,
    u = p.field.find((u) => u?.id === c.id);
  const next = (
    review: ReviewOp,
    mode: Mode,
    remaining = 1,
    optional = false,
  ) => s.steps.unshift({ ...e, review, mode, remaining, optional });
  const log = (msg: string) => s.log.push(info(c).name + " · " + msg);
  if (
    e.optional &&
    [4, 5, 9, 17, 25].includes(c.key) &&
    e.review !== "alephVent"
  )
    remember(p, c);
  switch (e.mode) {
    case "flip":
      p.damage[i].up = false;
      log("Flip 1.");
      break;
    case "counter":
      p.damage[i].up = true;
      log("Counter Flip 1.");
      break;
    case "vent":
      p.drop.push(...p.soul.splice(i, 1));
      log("Vent 1.");
      break;
    case "discard":
      p.drop.push(...p.hand.splice(i, 1));
      approvedHook(s,"discard",e.seat,-1,p.drop.at(-1)!,c);
      log("Discarded one card.");
      break;
    case "peek":
      if(p.approvedSet)approvedHook(s,"look",e.seat,-1,c);else lookBonus(p);
      if (i) p.deck.unshift(p.deck.pop()!);
      break;
    case "enemy":
      log(retire(s, q, i) + " retired.");
      break;
    case "stand":
      if(p.approvedSet){const r=p.field[i]!;if(r.rest){r.rest=false;approvedHook(s,"stand",e.seat,i,r)}} else observeStand(p, i);
      break;
  }
  if (e.remaining > 1 && e.mode !== "enemy") {
    next(e.review!, e.mode, e.remaining - 1);
    return;
  }
  switch (e.review) {
    case "blade":
      next(i === 1 ? "bladeMixed" : "bladeFlip", "flip", i);
      break;
    case "bladeMixed":
      next("bladeFlip", "vent");
      break;
    case "bladeFlip":
      next("bladeTarget", "enemy");
      break;
    case "nehalem": {
      const j = e.used![0];
      if (q.field[j]) log(retire(s, q, j) + " retired.");
      break;
    }
    case "overlord":
      if (e.mode === "flip") next("overlord", "discard", 2);
      else if (u) {
        if(p.approvedSet){u.rest=false;approvedHook(s,"stand",e.seat,p.field.indexOf(u),u)}else observeStand(p, p.field.indexOf(u));
        u.singleDrive = true;
        log("Stand · drive −1 this turn.");
      }
      break;
    case "ignite":
      if (u) grant(u, 5, c, "Ignite");
      break;
    case "insight":
      draw(p);
      if (u) grant(u, 3, c, "Insight");
      break;
    case "cocoa":
      if (e.mode === "grant") grant(p.field[i]!, 3, c, "Placed card on bottom");
      else if (i) next("cocoa", "grant");
      break;
    case "matchPower":
      if (u && s.attack) {
        s.attack.attackBonus =
          (s.attack.attackBonus ?? 0) +
          power(s, e.seat, 1) -
          power(s, e.seat, s.attack.from);
      }
      break;
    case "alephVent":
      next("refund", "counter", 3);
      break;
    case "asuraPower":
      if (e.mode === "flip") next("asuraPower", "stand");
      else grant(p.field[i]!, 5, c, "Grade 3 drive check");
      break;
    case "loh":
      next(i === 1 ? "lohOne" : "lohAll", "flip", 2 * i);
      break;
    case "lohOne":
    case "lohAll":
      if (e.mode === "flip")
        next(e.review, "vent", e.review === "lohOne" ? 4 : 8);
      else if (e.review === "lohOne") {
        if (allies.some((j) => q.field[j])) next("bladeTarget", "enemy");
      } else
        for (const j of allies)
          if (q.field[j]) log(retire(s, q, j) + " retired.");
      break;
    case "vortex":
      if (e.mode === "vent") {
        if (allies.some((j) => q.field[j])) next("vortex", "enemy");
      } else {
        if (u) grant(u, 5, c, "Retired Ally");
        if (
          p.damage.length === 5 &&
          p.soul.length >= 4 &&
          allies.some((j) => q.field[j])
        )
          next("extraVent", "vent", 4, true);
      }
      break;
    case "extraVent":
      next("extraRetire", "enemy", 2, true);
      break;
    case "extraRetire":
      if (u) grant(u, 5, c, "Retired Ally");
      if (e.remaining > 1 && allies.some((j) => q.field[j]))
        next("extraRetire", "enemy", 1, true);
      break;
    case "draw":
      draw(p, e.key === 25 && u === p.field[1] ? 2 : 1);
      break;
    case "libraMiss":
      if (e.mode === "flip") {
        draw(p);
        if (p.hand.length) next("libraMiss", "discard");
      }
      break;
    case "mocha":
      if (p.deck.length) {
        if(p.approvedSet)approvedHook(s,"look",e.seat,-1,c);else lookBonus(p);
        next("mochaPick", "option");
      }
      break;
    case "mochaPick": {
      const top = p.deck.splice(-2).reverse();
      p.hand.push(...top.splice(i, 1));
      p.deck.unshift(...top);
      break;
    }
  }
}
