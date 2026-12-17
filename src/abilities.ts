import { type Effect, effectMoves, effectTitle, placed } from "./bt01";
import { retirementTarget } from "./approved-passive";
import { reviewPlacement } from "./review-effects";
import { placement02 } from "./bt02";
import { isOrder } from "./cards";
import { skillsFor, cards, info, type Card, type Activation } from "./cards";
import type { State, Move, Player, SkillMove } from "./game";

export type Search =
  | "gancelot"
  | "bladeCall"
  | "recruit"
  | "search"
  | "scout"
  | "exchange"
  | "bladeRide"
  | "alephRide";
export type RideTrigger = (
  | { kind: "sweep"; slot: number; key?: number }
  | Effect
  | { kind: "starter"; id: string; draw?: boolean }
  | { kind: "inspire" }
  | { kind: "retire"; slot: number }
) & { identity?: Effect["identity"] };
export type Step =
  | { kind: "priority"; options: RideTrigger[]; seat?: 0 | 1; timing?: string }
  | RideTrigger
  | { kind: "legion"; remaining: number }
  | { kind: "find"; search: Search; origin?: Card }
  | { kind: "call"; key: number; copy: string; powered?: boolean; gancelot?:boolean; alfred?:boolean }
  | { kind: "soul"; remaining: number; effect: "vortex" | "sweep" }
  | { kind: "vortex"; remaining: number }
  | { kind: "material"; keys: number[]; search: Search; origin?: Card };

export const allies = [0, 2, 3, 4, 5];
const named = (list: (Card | null)[], keys: number[]) =>
  keys.every((k) => list.some((c) => c?.key === k));
export const soulNames = [14, 48, 24];
export const materials = (key: number) => (key === 12 ? [12, 3, 46] : [48, 24]);

export function payments(up: number[], cost: number): number[][] {
  if (!cost) return [[]];
  return up.flatMap((v, i) =>
    payments(up.slice(i + 1), cost - 1).map((rest) => [v, ...rest]),
  );
}
export const faceUp = (p: Player) =>
  p.damage.flatMap((d, i) => (d.up ? [i] : []));
export function skills(p: Player, moves: Move[], q?: Player) {
  const up = faceUp(p);
  if (!p.approvedSet && info(p.field[1]!).grade === 2 && up.length >= 3)
    p.drop.forEach((c, target) => {
      if (c.key === 37)
        for (const payment of payments(up, 3))
          moves.push({
            kind: "skill",
            effect: "revive",
            slot: -2,
            target,
            payment,
          });
    });
  p.hand.forEach((c, i) => {
    if (!p.personaSet && c.key === 10)
      moves.push({
        kind: "skill",
        effect: "exchange",
        slot: -1,
        target: i,
        payment: [],
      });
  });
  p.field.forEach((u, slot) => {
    if (!u || (p.approvedSet && u.key>27 && !info(u).mechanic)) return;
    function add(effect: Activation, cost = 0, target = -1) {
      const rows =
        skillsFor(u!,!!p.roundTwo,!!p.approvedSet,!!p.personaSet,!!p.supportSet);
      const skill = rows.find(
        (a) =>
          a.timing === "ACT" &&
          a.effect === (effect === "bladeCall" ? "recruit" : effect),
      );
      if (
        !skill ||
        (skill.zone === "Ally" && slot === 1) ||
        (skill.zone === "Persona" && slot !== 1)
      )
        return;
      if (
        skill.limit === "copy-turn" &&
        p.usedSkills?.includes(u!.id + "/" + skill.id)
      )
        return;
      for (const payment of payments(up, cost))
        moves.push({ kind: "skill", effect, slot, target, payment });
    }
    if (info(u).mechanic === "rally") add("rally", 1);
    if (p.roundTwo) {
      switch (u.key) {
        case 1:
          add("recruit", 2);
          if (slot === 1) add("bladeCall", 1);
          return;
        case 4:
          if (p.soul.length) add("ignite");
          return;
        case 5:
          add("fury", p.personaSet ? 2 : 3);
          return;
        case 6:
          if (p.deck.length) add("insight");
          return;
        case 10:
          add("focus", 2);
          return;
        case 13:
          if (p.soul.length >= 2 && (!q || allies.some((i) => retirementTarget(q,i))))
            add("vortex", 2);
          return;
        case 14:
        case 24:
          add("supply");
          return;
      }
    }
    switch (u.key) {
      case 1:
        add("recruit", 3);
        break;
      case 3:
        if (slot !== 1 && !u.rest) add("scout");
        break;
      case 4:
        add("ignite", 3);
        break;
      case 5:
        add("fury", 4);
        if (slot === 1 && named(p.soul, soulNames)) {
          const payments = soulNames.reduce<string[][]>(
            (choices, key) =>
              choices.flatMap((ids) =>
                p.soul.filter((c) => c.key === key).map((c) => [...ids, c.id]),
              ),
            [[]],
          );
          for (const soul of payments)
            moves.push({
              kind: "skill",
              effect: "restore",
              slot,
              target: -1,
              payment: [],
              soul,
            });
        }
        break;
      case 10:
        if (slot === 1 && named(p.soul, [2])) add("focus", 2);
        break;
      case 12:
      case 14:
        if (
          (u.key === 12
            ? slot !== 1 && info(p.field[1]!).grade === 1
            : slot === 1) &&
          named(
            allies.map((i) => p.field[i]),
            materials(u.key),
          )
        )
          add("ascend", 1);
        break;
      case 13:
        if (p.soul.length >= 8) add("vortex", 5);
        break;
      case 16:
        if (slot !== 1) add("search", 1);
        break;
      case 78:
        if (slot !== 1) add("mill");
        break;
      case 43:
      case 49:
      case 61:
        if (!u.rest) p.hand.forEach((_, j) => add("cycle", 0, j));
        break;
    }
  });
}
function eligible(search: Search, key: number) {
  const c = info({ key });
  if (!c || isOrder({ key, id: "" })) return false;
  switch (search) {
    case "recruit":
      return c.grade <= 2 && c.nation === "Keter Sanctuary";
    case "scout":
      return key === 12 || key === 46;
    case "search":
      return c.grade <= 1 && c.nation === "Dragon Empire";
    case "gancelot":
    case "exchange":
    case "bladeCall":
    case "bladeRide":
      return key === 2;
    case "alephRide":
      return key === 5;
  }
}
// Present identical copies in stable ID order, independent of hidden draw order.
export function searchCopies(p: Player, key: number) {
  return p.deck
    .filter((c) => c.key === key)
    .map((c) => c.id)
    .sort();
}
export function pendingMoves(s: State, step: Step): Move[] {
  const p = s.players[s.active],
    q = s.players[1 - s.active];
  const pick = (value: number): Move => ({ kind: "pick", value });
  const skip: Move = { kind: "skip" };
  const targets = allies.filter((i) => q.field[i]);
  switch (step.kind) {
    case "effect":
      return effectMoves(s, step);
    case "priority":
      return step.options.map((_, i) => pick(i));
    case "inspire":
      return [...allies.filter((i) => p.field[i]).map(pick), skip];
    case "legion":
      return p.drop.map((_, i) => pick(i));
    case "starter":
      return [...allies.map(pick), skip];
    case "find": {
      const ids = [...new Set(p.deck.map((c) => c.key))]
        .filter((k) => eligible(step.search, k))
        .sort((a, b) => a - b);
      return [
        ...ids.flatMap((value) =>
          searchCopies(p, value).map(
            (copy, i): Move =>
              i ? { kind: "pick", value, copy } : pick(value),
          ),
        ),
        skip,
      ];
    }
    case "call":
      return (step.gancelot ? [0,2].filter(i=>!p.field[i]) : allies).map(pick);
    case "material":
      return allies.filter((i) => p.field[i]?.key === step.keys[0]).map(pick);
    case "vortex":
      return [...targets.map(pick), skip];
    case "soul":
      return p.soul.map((_, i) => pick(i));
    case "sweep":
    case "retire": {
      const { kind: effect, slot } = step;
      const options: SkillMove[] = [];
      const valid =
        effect === "sweep"
          ? [-1]
          : targets.filter((i) => slot === 1 || info(q.field[i]!).grade >= 2);
      for (const payment of payments(faceUp(p), effect === "sweep" ? 5 : 2))
        for (const target of valid.length ? valid : [-1])
          options.push({ kind: "skill", effect, slot, target, payment });
      return [...options, skip];
    }
  }
}
export function queuePlacement(s: State, slot: number, previous?: Card) {
  const batch: RideTrigger[] = [];
  const p = s.players[s.active];
  if (
    previous &&
    (p.approvedSet ? info(previous).skills.some(a=>a.zone==="Soul" && /call this card from your Soul to an Ally circle or draw a card/i.test(a.text)) || previous.key===7 : [3, 16, 27, 32, 78, 2024, 2035].includes(previous.key) ||
      (p.roundTwo && previous.key === 7)) &&
    info(previous).nation === info(p.field[1]!).nation
  )
    batch.push({
      kind: "starter",
      id: previous.id,
      ...(p.roundTwo && (p.approvedSet && previous.key!==7 || [3, 16, 27].includes(previous.key))
        ? { draw: true }
        : {}),
    });
  if (previous && p.field[1] && info(p.field[1]).mechanic === "rally")
    batch.push({ kind: "inspire" });
  if (
    !p.roundTwo &&
    p.field[slot]?.key === 2 &&
    (slot === 1 || info(p.field[1]!).nation === "Keter Sanctuary") &&
    faceUp(p).length >= 2
  )
    batch.push({ kind: "retire", slot });
  if (p.roundTwo) batch.push(...reviewPlacement(s, slot, previous));
  const placement = p.approvedSet ? undefined : placed(s, slot) ?? placement02(s, slot);
  if (placement) batch.push(placement);
  if (batch.length > 1) s.steps.unshift({ kind: "priority", options: batch });
  else s.steps.unshift(...batch);
}
export const stepTitle = (step: Step) => {
  switch (step.kind) {
    case "effect":
      return effectTitle(step);
    case "priority":
      return "Choose which skill resolves first";
    case "inspire":
      return "On ride · +2K to an Ally";
    case "legion":
      return "Return " + step.remaining + " from Drop";
    case "starter":
      return step.draw ? "Call your starter or draw 1" : "Call from Soul";
    case "find":
      return "Search your deck";
    case "call":
      return "Call " + info({ key: step.key }).name;
    case "retire":
      return "Blaster Blade · retire";
    case "sweep":
      return (
        (step.key === 36 ? "Demon Eater" : "Lohengrin") + " · clear Allies"
      );
    case "material":
      return "Move " + cards[step.keys[0]].name + " to Soul";
    case "soul":
      return "Vent " + step.remaining + " from Soul";
    case "vortex":
      return "Retire up to " + step.remaining + " more";
  }
};
