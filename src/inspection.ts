import { skillUsageKey } from "./cards";
import { type Card, type cards, number } from "./cards";
import { actor, legal, type State } from "./game";
import { compareBattle, outlook } from "./battle";

type Skill = (typeof cards)[number]["skills"][number];

// Public constraints only. In particular, never test whether a search would find a card.
export function availability(s: State, c: Card, skill: Skill) {
  const [p, opponent] = s.players;
  if (opponent.field.some(x=>x?.id===c.id)) return "Opponent · " + skill.when;
  const slot = p.field.findIndex(u=>u?.id===c.id);
  const here = slot >= 0 ? slot === 1 ? "Persona" : "Ally" :
    p.hand.some(x=>x.id===c.id) ? "Hand" : p.drop.some(x=>x.id===c.id) ? "Drop" : "";
  if (!here) return "Condition · " + skill.when;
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
  const branches = skill.cost.split(/\s+or\s+/i).filter(cost => !/^Persona /i.test(cost) || here==="Persona");
  const flips = branches.map(cost => Number(/^(?:Persona )?flip (\d+)\b/i.exec(cost)?.[1] ?? 0));
  const minimum = Math.min(...flips);
  const up = p.damage.filter(d=>d.up).length;
  if (flips.length && up < minimum)
    return "Needs " + minimum + " face-up damage. You have " + up + ".";
  const vent = /^vent (\d+)\b/i.exec(skill.cost);
  if (vent && branches.length===1 && p.soul.length < +vent[1])
    return "Needs " + vent[1] + " Soul. You have " + p.soul.length + ".";
  if (skill.timing==="ACT" && /^Main/i.test(skill.when) && (s.phase!=="main" || s.active))
    return "Requires your Main phase";
  return "Conditional · " + skill.when;
}

export function forecast(s: State) {
  if (!s.attack || s.attack.damage || s.phase==="over") return "";
  const c = compareBattle(s);
  return "Forecast · " + number(c.attack) + " vs " + number(c.defense) +
    " · " + number(c.shield) + " shield · " + c.critical + " Critical · " +
    s.attack.drive + " checks left · " + outlook(s,c);
}
