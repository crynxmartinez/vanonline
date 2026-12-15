// Describes the engine's local effects. Conditions and targets are evaluated
// against the current board by legal(), including after another effect resolves.
export type Zone =
  | "Persona"
  | "Ally"
  | "Field"
  | "Hand"
  | "Soul"
  | "G"
  | "Order"
  | "Deck"
  | "Guardian"
  | "Drop"
  | "Check";
type Limit = "none" | "copy-turn" | "placement" | "player-game" | "order-turn";
function spec(
  zone: Zone,
  when: string,
  cost: string,
  target: string,
  duration = "instant",
  limit: Limit = "none",
) {
  return { zone, when, cost, target, duration, limit };
}
const passive = (z: Zone = "Field") =>
  spec(z, "while condition holds", "none", "source", "continuous");
const check = spec(
  "Check",
  "revealed",
  "none",
  "as specified by trigger",
  "turn or instant",
);
const guard = spec(
  "Guardian",
  "guard from hand",
  "discard another card from hand",
  "attacked unit",
  "battle",
);
const ride = spec("Soul", "when ridden", "none", "own Ally circle");
const charge = spec("Persona", "start of Main", "none", "self", "turn");
const cycle = spec(
  "Field",
  "Main while standing",
  "rest and discard 1",
  "self",
);
const boost = spec(
  "Ally",
  "boost named unit",
  "none",
  "supported unit",
  "battle",
);
const whenHit = (target: string, cost: string, zone: Zone = "Field") =>
  spec(zone, "attack hits", cost, target);
const attack = (zone: Zone = "Field") =>
  spec(zone, "on attack", "none", "self", "battle");
const rush = spec("Ally", "on attack", "vent 1", "self", "battle");
const recycle = spec(
  "Ally",
  "on boost",
  "none",
  "boosted unit",
  "battle and end phase",
);
const freeze = spec(
  "Field",
  "on placement",
  "flip 2",
  "enemy Ally",
  "next Stand phase",
);
const recharge = spec("Ally", "on placement", "none", "damage");
const absorb = spec("Guardian", "enters Drop", "none", "Soul");
const specs: Record<string, ReturnType<typeof spec>> = {
  "1.CONT.0": passive("Persona"),
  recruit: spec("Field", "Main", "flip 3", "up to 1 grade 2 or lower unit"),
  "2.AUTO.0": spec("Persona", "on ride", "flip 2", "enemy Ally"),
  "2.AUTO.1": spec("Ally", "on call", "flip 2", "enemy Ally G2+"),
  "3.AUTO.0": ride,
  "16.AUTO.0": ride,
  scout: spec("Ally", "Main while standing", "rest", "up to 1 named unit"),
  ignite: spec("Field", "Main", "flip 3", "self", "turn"),
  fury: spec("Field", "Main", "flip 4", "self", "turn"),
  restore: spec("Persona", "Main", "3 named Soul cards", "own damage"),
  "9.AUTO.0": charge,
  "13.AUTO.0": charge,
  "9.AUTO.1": spec(
    "Field",
    "hit",
    "flip 5 and spend 8 Soul",
    "all enemy Allies",
  ),
  focus: spec("Persona", "Main with named Soul", "flip 2", "self", "turn"),
  exchange: spec("Hand", "Main", "return source", "up to 1 named unit"),
  "12.ascend": spec(
    "Ally",
    "Main with G1 Persona",
    "flip 1 and move 3 named units",
    "ride from deck",
  ),
  "14.ascend": spec(
    "Persona",
    "Main",
    "flip 1 and move 2 named units",
    "ride from deck",
  ),
  vortex: spec(
    "Field",
    "Main",
    "flip 5 and spend 8 Soul",
    "up to 3 enemy Allies",
  ),
  search: spec(
    "Ally",
    "Main",
    "flip 1 and retire source",
    "up to 1 grade 1 or lower unit",
  ),
  "23.CONT.0": spec("Field", "attack", "none", "same-column rear Ally"),
  "41.AUTO.0": spec(
    "Field",
    "attack with larger hand",
    "none",
    "self",
    "battle",
  ),
  "6.CONT.0": passive("Persona"),
  "6.AUTO.1": spec("Persona", "start of Main", "none", "Soul and deck"),
  "6.AUTO.2": whenHit("draw up to five", "flip 5 and vent 8"),
  "7.AUTO.0": spec("Field", "on placement", "none", "top of deck"),
  "8.AUTO.1": spec("Persona", "grade 3 drive check", "none", "Ally"),
  "17.AUTO.0": whenHit("draw", "flip 2"),
  "18.AUTO.0": attack(),
  "20.AUTO.1": rush,
  "25.AUTO.0": whenHit("draw two and return one", "flip 2", "Persona"),
  "25.AUTO.1": whenHit("draw", "flip 2", "Ally"),
  "27.AUTO.0": ride,
  "27.AUTO.1": recycle,
  "28.AUTO.0": spec("Persona", "start of Main", "none", "Soul and damage"),
  "28.AUTO.1": whenHit("all units", "flip 5 and vent 8"),
  "29.AUTO.0": spec("Field", "when boosted", "none", "self", "turn"),
  "31.AUTO.0": boost,
  "32.AUTO.0": ride,
  "32.AUTO.1": recycle,
  "33.AUTO.0": attack("Persona"),
  "33.AUTO.1": spec("Persona", "on attack", "retire own Ally", "self", "turn"),
  "34.AUTO.0": spec("Ally", "enters Drop", "flip 1", "search Shieldon"),
  "35.AUTO.0": attack("Persona"),
  "35.AUTO.1": whenHit("opponent discards", "flip 1"),
  "36.AUTO.0": charge,
  "36.AUTO.1": whenHit("all enemy Allies", "flip 5 and vent 8"),
  revive: spec("Drop", "Main with grade 2 Persona", "flip 3", "ride self"),
  "39.CONT.0": passive("Persona"),
  "39.AUTO.1": freeze,
  "44.AUTO.0": boost,
  "50.AUTO.0": boost,
  "55.AUTO.0": spec("Ally", "boost Persona", "none", "Persona", "battle"),
  "59.AUTO.0": recharge,
  "62.AUTO.0": recharge,
  "68.AUTO.0": attack(),
  "69.AUTO.0": spec(
    "Ally",
    "boosted attack hits",
    "flip 1",
    "opponent discards",
  ),
  "70.AUTO.0": spec("Guardian", "on placement", "flip 1", "opponent discards"),
  "71.AUTO.0": whenHit("Soul", "none"),
  "72.AUTO.0": boost,
  "73.AUTO.0": absorb,
  "74.AUTO.0": rush,
  "76.AUTO.0": absorb,
  "78.AUTO.0": ride,
  mill: spec("Ally", "Main", "move source into Soul", "deck"),
  "79.AUTO.0": freeze,
  cycle,
  "11.CONT.0": passive("Deck"),
  "11.AUTO.1": guard,
  "15.CONT.0": passive("Deck"),
  "15.AUTO.1": guard,
  "19.CONT.0": passive("Deck"),
  "19.AUTO.1": guard,
  TRIG: check,
  CONT: passive(),
  rally: spec("Ally", "Main", "flip 1", "self", "turn", "copy-turn"),
};
export function describeSkill(
  key: number,
  index: number,
  timing: string,
  effect?: string,
) {
  const id = key + "." + (effect ?? timing + "." + index);
  const data = specs[id] ?? specs[effect ?? timing];
  if (!data) throw Error("Missing skill specification " + id);
  return { id, ...data };
}
