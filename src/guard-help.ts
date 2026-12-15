import { actor, apply, legal, type Move, type State } from "./game";
import { compareBattle } from "./battle";
import { rules } from "./legacy";
export function passCount(attack: number, defense: number, checks: number) {
  const n = Math.ceil((defense - attack) / rules.trigger);
  return n <= 0
    ? "Would hit"
    : n > checks
      ? "No pass from triggers"
      : n === 1
        ? "One to pass"
        : n === 2
          ? "Two to pass"
          : n + " to pass";
}
export function suggestGuards(s: State) {
  const result: {
    label: string;
    moves: Move[];
    shield: number;
    count: number;
  }[] = [];
  if (!s.attack || s.phase !== "guard" || s.steps.length || actor(s) !== 0)
    return result;
  const base = compareBattle(s),
    checks = s.attack.drive;
  if (base.blocked) return result;
  const choices = legal(s);
  const groups = new Map<string, Move[]>();
  for (const m of choices) {
    if (!["guard", "gGuard", "intercept", "blitz"].includes(m.kind)) continue;
    const id = "id" in m ? m.id : "slot" in m ? "slot" + m.slot : "";
    groups.set(id, [...(groups.get(id) ?? []), m]);
  }
  // Each group consumes one physical card. Keep order and G costs distinct.
  const plans = new Map<
    string,
    { moves: Move[]; margin: number; g: string[]; order: boolean }
  >();
  plans.set("0::false", {
    moves: [],
    margin: base.defense - base.attack,
    g: [],
    order: false,
  });
  for (const group of groups.values()) {
    const earlier = [...plans.values()];
    for (const move of group) {
      const c = compareBattle(apply(s, move));
      const gain = c.defense - c.attack - base.defense + base.attack;
      if (gain <= 0) continue;
      for (const a of earlier) {
        if (
          a.margin > checks * rules.trigger ||
          (move.kind === "blitz" && a.order) ||
          (move.kind === "gGuard" && a.g.includes(move.guardian))
        )
          continue;
        const g = move.kind === "gGuard" ? [...a.g, move.guardian].sort() : a.g;
        const margin = a.margin + gain,
          order = a.order || move.kind === "blitz";
        const key = [margin, g.join(","), order].join(":");
        const existing = plans.get(key);
        if (!existing || existing.moves.length > a.moves.length + 1)
          plans.set(key, { moves: [...a.moves, move], margin, order, g });
      }
    }
  }
  const options = [...plans.values()]
    .filter((p) => p.moves.length)
    .sort((a, b) => a.moves.length - b.moves.length || a.margin - b.margin);
  for (let i = 0; i <= checks; i++) {
    if (base.defense - base.attack > i * rules.trigger) continue;
    for (const plan of options) {
      if (plan.margin <= i * rules.trigger) continue;
      let c;
      try {
        c = compareBattle(plan.moves.reduce(apply, s));
      } catch {
        continue;
      }
      if (c.defense - c.attack <= i * rules.trigger) continue;
      if (!result.some((r) => r.moves === plan.moves))
        result.push({
          label:
            (result.length ? "" : "Minimum · ") +
            passCount(c.attack, c.defense, checks),
          moves: plan.moves,
          count: plan.moves.length,
          shield: c.shield - base.shield,
        });
      break;
    }
  }
  const pg = choices.find((m) => m.kind === "sentinel");
  if (pg)
    result.push({
      label: "Perfect Guard · choose discard",
      moves: [pg],
      shield: 0,
      count: 2,
    });
  return result;
}
