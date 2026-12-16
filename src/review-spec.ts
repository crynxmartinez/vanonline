import type { Activation } from "./cards";
import type { Zone } from "./skill-spec";
import { approvedText } from "./review-text";

function rule(
  timing: "ACT" | "CONT" | "TRIG" | "AUTO",
  zone: Zone,
  when: string,
  cost: string,
  target: string,
  duration = "instant",
  once = false,
  effect?: Activation,
) {
  return {
    timing,
    zone,
    when,
    cost,
    target,
    duration,
    limit: once ? ("copy-turn" as const) : ("none" as const),
    ...(effect ? { effect } : {}),
  };
}
const act = (
  effect: Activation,
  zone: Zone,
  cost: string,
  target: string,
  duration = "instant",
  once = true,
) => rule("ACT", zone, "Main", cost, target, duration, once, effect);
const cont = (zone: Zone, when: string) =>
  rule("CONT", zone, when, "none", "source", "continuous");
const auto = (
  zone: Zone,
  when: string,
  cost: string,
  target: string,
  duration = "instant",
  once = false,
) => rule("AUTO", zone, when, cost, target, duration, once);
const starter = auto("Soul", "when ridden", "none", "Ally circle or draw");
const charge = auto(
  "Persona",
  "start of Main",
  "none",
  "Soul and self",
  "turn",
);
const critical = rule(
  "TRIG",
  "Check",
  "revealed",
  "none",
  "Power and Critical separately",
  "turn",
);
const sentinel = [
  cont("Deck", "four total"),
  auto(
    "Guardian",
    "guard from hand",
    "discard another card from hand",
    "attacked unit",
    "battle",
  ),
];
const specs: Partial<Record<number, ReturnType<typeof rule>[]>> = {
  1: [
    cont("Persona", "your turn"),
    act(
      "recruit",
      "Field",
      "Flip 2 or Persona Flip 1",
      "grade 2 or lower, or Blaster Blade",
      "turn",
    ),
  ],
  2: [
    auto("Field", "on placement", "Flip 2 or Flip 1 and Vent 1", "enemy Ally"),
    cont("Persona", "your turn with 4+ Allies"),
  ],
  3: [starter, act("scout", "Ally", "Rest", "Flogal or Future Knight, Llew")],
  4: [
    act("ignite", "Field", "Vent 1", "self", "turn"),
    auto("Field", "attack hits", "Flip 2 and discard 2", "self", "turn", true),
  ],
  5: [
    act(
      "fury",
      "Persona",
      "Flip 3, optional named Vent 3",
      "self and damage",
      "turn",
    ),
    auto(
      "Persona",
      "Embodiment Ally attacks",
      "none",
      "attacking Ally",
      "battle",
      true,
    ),
  ],
  6: [
    cont("Persona", "your turn with four or more in hand"),
    act("insight", "Persona", "Essence 1", "top card and self", "turn"),
  ],
  7: [
    auto(
      "Field",
      "on placement",
      "none",
      "top card, then a friendly unit if bottomed",
      "turn",
    ),
    auto("Soul", "when ridden", "none", "Ally circle"),
  ],
  8: [
    auto("Persona", "grade 2 drive check", "none", "own Ally"),
    auto("Persona", "grade 3 drive check", "Flip 1", "own Ally", "turn"),
  ],
  9: [
    charge,
    auto(
      "Field",
      "attack hits",
      "Flip 2 and Vent 4, or Flip 4 and Vent 8",
      "one or all enemy Allies",
      "instant",
      true,
    ),
  ],
  10: [
    act("exchange", "Hand", "return source", "Blaster Blade", "instant", false),
    act("focus", "Persona", "Flip 2", "self and all Blaster Blades", "turn"),
  ],
  11: sentinel,
  12: [
    critical,
    act(
      "ascend",
      "Ally",
      "Flip 1 and put source, Barcgal and Flogal into Soul with grade 1 Persona",
      "ride Blaster Blade",
      "turn",
      false,
    ),
  ],
  13: [
    charge,
    act(
      "vortex",
      "Persona",
      "Flip 2 and Vent 2, optional Vent 4 with five damage",
      "one enemy Ally, up to two more and self",
      "turn",
    ),
  ],
  14: [act("supply", "Ally", "source to Soul", "draw", "instant", false)],
  15: sentinel,
  16: [
    starter,
    act(
      "search",
      "Ally",
      "Flip 1 and retire source",
      "grade 1 or lower",
      "instant",
      false,
    ),
  ],
  17: [
    auto(
      "Field",
      "end of battle after hit or boosted against Persona",
      "Flip 1",
      "draw and discard on miss",
      "instant",
      true,
    ),
  ],
  18: [
    cont("Field", "also Guardian with three distinct Battle Sisters"),
    auto("Soul", "when ridden", "Vent 1", "top two cards"),
  ],
  19: sentinel,
  20: [
    auto("Field", "on placement", "none", "self", "turn"),
    auto("Ally", "attacks", "Vent 1", "self", "battle"),
  ],
  21: [cont("Ally", "boosted during battle")],
  22: [
    auto("Ally", "on placement", "Flip 1", "same-column enemy back row Ally"),
  ],
  23: [
    cont("Field", "may attack same-column back row"),
    auto("Ally", "attacks rear row", "none", "self", "battle"),
  ],
  24: [critical, act("supply", "Ally", "source to Soul", "draw")],
  25: [
    auto("Ally", "attack hits", "Flip 1", "draw 1", "instant", true),
    auto("Persona", "attack hits", "Flip 2", "draw 2", "instant", true),
  ],
  26: [
    auto("Field", "look at deck top by skill", "none", "self", "turn", true),
  ],
  27: [
    rule(
      "TRIG",
      "Check",
      "revealed",
      "none",
      "own unit and eligible damage",
      "turn or instant",
    ),
    starter,
    auto(
      "Ally",
      "on boost",
      "none",
      "boosted unit and source",
      "battle and end phase",
    ),
  ],
};
export const reviewedSkills = (key: number) =>
  specs[key]?.map((skill, i) => ({
    ...skill,
    id: key + "." + (skill.effect ?? skill.timing + "." + i),
    text: approvedText[key][i],
  }));
