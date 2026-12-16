import { compareBattle, shieldLines, type Resolution } from "./battle";
import type { State } from "./game";
import { info } from "./cards";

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

export function beats(frame: Combat, speed: number, reduced: boolean) {
  const steps: {
    kind: "lock" | "count" | "strike" | "contact" | "result" | "cleanup";
    ms: number;
  }[] = [];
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
      ms: reduced ? 450 : Math.max(350, 700 / speed),
    });
  }
  if (frame.guards.some((g) => g.dest !== "hold"))
    steps.push({ kind: "cleanup", ms: reduced ? 90 : 300 / speed });
  return steps;
}

export function verdict(frame: Combat): [string, string] {
  const diff = frame.attack - frame.defense;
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
