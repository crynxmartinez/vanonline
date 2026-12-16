import { compareBattle, shieldLines, type Resolution } from "./battle";
import type { State } from "./game";
import { info } from "./cards";
import { expanded, type Presentation } from "./cinema";

// All positions are relative to the attacking seat on the enclosing event.
// Never include instance IDs, raw comparison lines or the contents of a hand.
export type GuardFace = {
  key: number;
  shield: number;
  source: "hand" | "g" | "drop" | number;
  dest: "drop" | "soul" | "g" | "hold";
};
export type Combat = {
  from: number;
  to: number;
  attack: number;
  defense: number;
  shield: number;
  guards: GuardFace[];
  lock: boolean;
  outcome?: Resolution["outcome"];
};

export function combatFrame(
  before: State,
  after: State,
  lock: boolean,
  result?: Resolution,
): Combat {
  const a = before.attack!;
  const owner = 1 - before.active;
  const p = after.players[owner];
  const lines = shieldLines(before);
  const guards: GuardFace[] = a.guards.map((c) => ({
    key: c.key,
    shield: lines.find((line) => line.unitId === c.id)?.amount ?? 0,
    source: info(c).mechanic === "guardian" ? "g" : "hand",
    dest: after.attack
      ? "hold"
      : p.soul.some((x) => x.id === c.id)
        ? "soul"
        : p.g.some((x) => x.id === c.id)
          ? "g"
          : "drop",
  }));
  if (a.blitz) {
    const line = lines[a.blitz.index];
    const card = before.players[owner].drop.find((c) => c.id === a.blitz!.id);
    if (card)
      guards.splice(a.blitz.index, 0, {
        key: card.key,
        shield: line.amount,
        source: "drop",
        dest: "hold",
      });
  }
  const { attack, defense, shield } = result ?? compareBattle(before);
  return {
    from: a.from,
    to: a.to,
    attack,
    defense,
    shield,
    guards,
    lock,
    ...(result && { outcome: result.outcome }),
  };
}

export function beats(
  frame: Combat,
  speed: number,
  reduced: boolean,
  mode: Presentation = "Standard",
) {
  reduced ||= mode === "Reduced Motion";
  const steps: {
    kind:
      | "lock"
      | "shield"
      | "count"
      | "prepare"
      | "strike"
      | "contact"
      | "reaction"
      | "result"
      | "cleanup";
    ms: number;
  }[] = [];
  if (!reduced && expanded(mode)) {
    const put = (kind: (typeof steps)[number]["kind"], time: number) =>
      steps.push({ kind, ms: time / speed });
    if (frame.lock) {
      put("lock", frame.guards.length ? 500 : 320);
      if (frame.guards.length) put("shield", 400);
      if (frame.shield) put("count", 400);
    }
    if (frame.outcome) {
      put("prepare", 350);
      put("strike", 300);
      put("contact", 180);
      put("reaction", 400);
      put("result", 1000);
    }
    if (frame.guards.some((g) => g.dest !== "hold")) put("cleanup", 450);
    return steps;
  }
  if (mode === "Quick") speed *= 1.7;
  if (frame.lock) {
    steps.push({
      kind: "lock",
      ms: reduced ? 100 : (frame.guards.length ? 300 : 160) / speed,
    });
    if (!reduced && frame.shield)
      steps.push({ kind: "count", ms: 250 / speed });
  }
  if (frame.outcome) {
    if (!reduced)
      steps.push(
        { kind: "strike", ms: 200 / speed },
        { kind: "contact", ms: 100 / speed },
      );
    steps.push({
      kind: "result",
      ms: reduced ? 1100 : Math.max(350, 700 / speed),
    });
  }
  if (frame.guards.some((g) => g.dest !== "hold"))
    steps.push({ kind: "cleanup", ms: reduced ? 90 : 300 / speed });
  return steps;
}

export function verdict(
  frame: Combat,
  mode: Presentation = "Standard",
): [string, string] {
  const diff = frame.attack - frame.defense;
  if (mode !== "Standard") {
    if (frame.outcome === "Perfect guard")
      return ["Perfect guard", "Attack prevented"];
    if (frame.outcome === "Hit" && diff > 0 && frame.guards.length)
      return ["Guard broken", (diff * 1000).toLocaleString("en-US") + " over"];
  }
  switch (frame.outcome) {
    case "Perfect guard":
      return ["Perfect guard", "Attack stopped"];
    case "Blocked":
      return [
        frame.guards.length ? "Blocked" : "Miss",
        (-diff * 1000).toLocaleString("en-US") + " short",
      ];
    case "Hit":
    case "Ally retired":
      return [
        frame.outcome,
        !diff
          ? "Equal Power"
          : frame.guards.length
            ? "Guard broken"
            : "Direct hit",
      ];
    default:
      return [frame.guards.length ? "Guard" : "No guard", "Confirmed"];
  }
}
