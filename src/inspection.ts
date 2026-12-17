import { info, skillUsageKey } from "./cards";
import { type Card, type cards, number } from "./cards";
import { actor, legal, type State } from "./game";
import { compareBattle, outlook } from "./battle";

type Skill = (typeof cards)[number]["skills"][number];

// Only count visible resources. A sufficient count does not guarantee a
// legal target or satisfy a conditional cost. The engine owns that decision.
export function resourceCost(s: State, cost: string, source?: Card) {
  const p = s.players[0];
  const parts: string[] = [], missing: string[] = [];
  function spend(name: string, available: number, count: number) {
    if (!count) return;
    if (count > available) missing.push("Needs " + count + " " + name + ". You have " + available + ".");
    parts.push(name + " " + available + " → " + Math.max(0, available - count));
  }
  const count = (quantity?: string) => quantity ? ({ a:1, one:1, two:2, three:3 } as Record<string,number>)[quantity.toLowerCase()] ?? Number(quantity) : 0;
  const flip = /(?<!counter )\bflip (\d+)\b/i.exec(cost);
  const vent = /\bvent (\d+)\b/i.exec(cost);
  const discard = /\bdiscard (a|one|two|three|\d+)\b/i.exec(cost);
  const retire = /\bretire (a|one|two|three|\d+) (?:of your )?(?:other )?All(?:y|ies)\b/i.exec(cost);
  const copy = /\bdiscard (?:one |a )?[“"]([^”"]+)[”"]/i.exec(cost);
  spend("face-up damage", p.damage.filter(d => d.up).length, count(flip?.[1]));
  spend("Soul", p.soul.length, count(vent?.[1]));
  spend("hand", p.hand.length, count(discard?.[1]));
  spend("Allies", p.field.filter((u, i) => i !== 1 && u).length, count(retire?.[1]));
  if (copy && !p.hand.some(c => info(c)?.name === copy[1])) missing.push("Needs " + copy[1] + " in hand.");
  if (source && /\brest this unit\b/i.test(cost) && p.field.some(u => u?.id === source.id && u.rest))
    missing.push("Requires a standing unit.");
  return { cost, changes: parts.join(" · "), missing };
}
export function resourceBranches(s: State, c: Card, skill: Skill) {
  const p = s.players[0];
  if (![...p.field, ...p.hand, ...p.drop, ...p.soul].some(x => x?.id === c.id)) return [];
  const printed = [...skill.text.matchAll(/COST \[([^\]]+)\]/gi)].map(m => m[1]);
  const costs = printed.length ? printed : skill.cost === "none" ? [] : skill.cost.split(/\s+or\s+/i);
  return costs.map(cost => resourceCost(s, cost, c));
}

// Public constraints only. In particular, never test whether a search would find a card.
export function availability(s: State, c: Card, skill: Skill) {
  const [p, opponent] = s.players;
  if (opponent.field.some(x=>x?.id===c.id)) return "Opponent · " + skill.when;
  const slot = p.field.findIndex(u=>u?.id===c.id);
  const here = slot >= 0 ? slot === 1 ? "Persona" : "Ally" :
    p.hand.some(x=>x.id===c.id) ? "Hand" : p.drop.some(x=>x.id===c.id) ? "Drop" :
    p.soul.some(x=>x.id===c.id) ? "Soul" : "";
  if (!here) return "Condition · " + skill.when;
  if (skill.timing === "AUTO") {
    const pending = s.steps.some(t => (t.kind === "priority" ? t.options : [t]).some(
      e => e.kind === "effect" && (e.identity?.card.id ?? e.source?.id) === c.id,
    ));
    if (pending && info(c).skills.every(a => a.timing === "AUTO"))
      return info(c).skills.length === 1 ? "Pending AUTO · " + skill.when : "Pending effect on this card · " + skill.when;
  }
  if (skill.limit === "copy-turn" && p.usedSkills?.includes(skillUsageKey(c,skill)))
    return "Already used this turn";
  if (here !== skill.zone && !(skill.zone==="Field" && slot>=0) &&
    !(skill.zone==="Guardian" && here==="Hand"))
    return "Requires " + skill.zone + " · " + skill.when;
  if (skill.timing === "CONT") return "Continuous · " + skill.when;
  if (skill.timing === "ACT" && !actor(s) &&
      legal(s).some(m=>m.kind==="skill" &&
        (slot>=0 ? m.slot===slot : m.slot===-1 ? p.hand[m.target]?.id===c.id : m.slot===-2 && p.drop[m.target]?.id===c.id) &&
        (m.effect===skill.effect || skill.effect==="recruit" && m.effect==="bladeCall")))
    return "Available now";
  if (skill.timing==="ACT" && /^Main/i.test(skill.when) && (s.phase!=="main" || s.active))
    return "Requires your Main phase";
  const branches = resourceBranches(s,c,skill);
  if (branches.length && branches.every(b => b.missing.length))
    return "Insufficient cost · " + [...new Set(branches.flatMap(b => b.missing))].join(" ");
  return "Conditional · " + skill.when;
}

export function forecast(s: State) {
  if (!s.attack || s.attack.damage || s.phase==="over") return "";
  const c = compareBattle(s);
  return "Forecast · " + number(c.attack) + " vs " + number(c.defense) +
    " · " + number(c.shield) + " shield · " + c.critical + " Critical · " +
    s.attack.drive + " checks left · " + (c.defense > c.attack && !c.blocked ? number(c.defense - c.attack) + " short · " : "") +
    outlook(s,c) + (s.attack.to === 1 && !c.blocked && c.attack + s.attack.drive * 5 >= c.defense &&
      s.players[1 - s.active].damage.length + c.critical + s.attack.drive >= 6 ? " · Possible sixth damage" : "");
}
