import {
  auto,
  act,
  cont,
  sentinel,
  charge,
  starter,
  intercept,
} from "./bt02-skills";
import { expansionData } from "./expansion-data";
const names = new Map(expansionData.map(([k, n]) => [k, n]));
type Rule =
  ReturnType<typeof auto> | ReturnType<typeof act> | ReturnType<typeof cont>;
export const expansionRules: Record<number, Rule[]> = {};
function add(keys: number | number[], ...rules: Rule[]) {
  for (const k of [keys].flat()) (expansionRules[k] ??= []).push(...rules);
}
const P = "Persona",
  A = "Ally",
  F = "Field";
const placed = (text: string, zone: typeof P | typeof F | typeof A = "Field") =>
  auto(zone, "placed", "On placement, " + text);
const attack = (text: string, zone: typeof P | typeof F | typeof A = "Field") =>
  auto(zone, "attack", "When attacking, " + text);
const hit = (text: string, zone: typeof P | typeof F | typeof A = "Field") =>
  auto(zone, "hit", "On hit, " + text);
const personaHit = (
  text: string,
  zone: typeof P | typeof F | typeof A = "Field",
) => auto(zone, "hit Persona", "On hitting a Persona, " + text);
const boosted = (text: string) => auto(A, "boost", "When boosting, " + text);
const onRide = (text: string) => auto(P, "when ridden", text);
const flipDraw = hit("you may pay COST [Flip 2] to draw 1.");
const restraint = cont(F, "Restraint. This unit cannot attack.");
const conditional = {
  offNationOnly: true,
  ...cont(F, "Power −2,000 if any of your units belongs to another nation."),
};
const boostSoul = auto(
  A,
  "boost hit",
  "When the boosted attack hits, you may Essence 1, then shuffle this Ally into your deck.",
);
const transfer = auto(
  A,
  "boost hit",
  "When the boosted attack hits, you may pay COST [discard 1] to draw 1.",
);
const six = cont(F, "On your turn with 6 or more cards in Soul, Power +3,000.");
export const sentinels = [3011, 3016, 3017, 4011, 4014, 4017, 5011, 5013, 7007];
add(sentinels, ...sentinel);
add([3001, 4032, 5036], charge);
add(
  3001,
  act(
    F,
    "COST [Vent 8 and Flip 5]. Move an enemy Ally onto their Persona. At turn end they ride a card of their choice from Soul.",
  ),
);
add(
  3002,
  cont(P, "On your turn, Power +1,000 per card in your Soul."),
  act(
    P,
    "COST [Flip 1 and move an Ally to Soul]. Your opponent retires one of their Allies.",
  ),
);
const swap =
  "you may pay COST [Flip 1 and move this Ally to Soul] to call a different name from Soul.";
add([3003, 3015], hit(swap, A));
add(3030, auto(A, "boost hit", "When the boosted attack hits, " + swap));
add(
  [3004, 3035, 3058],
  auto(
    F,
    "retirement",
    "On your turn, each other Ally sent from the field to Drop gives this unit Power +1,000 for the turn.",
  ),
);
add(
  [3005, 3066],
  attack("with at least two grade 3 units, Power +3,000 this battle."),
);
add(
  3006,
  cont(
    F,
    "Power −2,000 unless Soul contains Half Moon, Crescent Moon and Ichibyoshi.",
  ),
  act(
    P,
    "With at least 6 in Soul, COST [Flip 2]. Draw 2, then move a hand card to Soul.",
  ),
);
add(
  3007,
  placed("with Crescent Moon and Ichibyoshi in Soul, you may Essence 2.", P),
);
export const moon: Record<number, number> = {
  3039: 3073,
  3073: 3007,
  3007: 3006,
  3037: 3067,
  3067: 3064,
  3064: 3018,
};
for (const [from, to] of Object.entries(moon))
  add(
    +from,
    auto(
      P,
      "ride phase",
      "At Ride start, check the top 5. You may ride " +
        names.get(to) +
        " instead of normal riding. Put the rest on the bottom in any order.",
    ),
  );
add(3008, act(P, "COST [Rest an Ally]. Power +3,000 this turn."));
add(
  3009,
  act(
    P,
    "With Werwolf Sieger in Soul, COST [Flip 2]. Power +5,000 and Critical +1 this turn.",
  ),
  act(
    "Hand",
    "Reveal this card and return it to the deck. Find up to 1 Werwolf Sieger for your hand, then shuffle.",
  ),
);
add(
  3010,
  placed("you may pay COST [Flip 2] to retire a grade 2 or lower enemy Ally."),
);
add(
  3012,
  auto(
    A,
    "Soul growth",
    "During your Main, Power +3,000 this turn for each card added to Soul.",
  ),
);
add(
  3013,
  auto(
    P,
    "start of Main",
    "At Main start, Essence 1, then check the top card and leave it there or move it to the bottom.",
  ),
  act(
    F,
    "COST [Vent 8 and Flip 5]. Move all opposing grade 0 and 1 Allies to their owner's Soul.",
  ),
);
add(
  [3014, 3031],
  cont(F, "On your turn with Crimson Beast Tamer in Soul, Power +3,000."),
);
add(
  3018,
  cont(
    F,
    "Power −2,000 unless Soul contains Tribulations, Quests and Drangal.",
  ),
  act(
    P,
    "With at least 6 in Soul, COST [Flip 2]. Power +3,000 and Critical +1 this turn.",
  ),
);
add(
  [3019, 3077],
  attack("if your opponent has at most two Allies, Power +3,000 this battle."),
);
export const thresholds: Record<number, number> = {
  3020: 14,
  4004: 15,
  4012: 14,
  4027: 12,
  4029: 13,
};
for (const [k, n] of Object.entries(thresholds))
  add(
    +k,
    attack(
      "with at least " +
        n +
        ",000 Power before boosting, " +
        (+k === 4012
          ? "draw 1 on hitting a Persona."
          : +k === 4027
            ? "Stand 1 Ally on hitting a Persona."
            : "Critical +1 this battle."),
      P,
    ),
  );
add(
  3021,
  restraint,
  act(F, "COST [Vent 3]. Ignore Restraint this turn."),
  auto(P, "boosted", "While boosted, Power +5,000 this battle."),
);
add([3023, 3045, 3065, 3068], six);
add([3024, 3029, 6022, 7023], placed("you may Essence 1."));
add(
  [3025, 3032, 6023],
  onRide("When another unit rides this unit, you may Essence 1."),
);
add(
  3026,
  placed(
    "you may pay COST [Flip 2] to retire a grade 1 or lower opposing Ally.",
  ),
);
add(
  3027,
  cont(P, "On your turn with Crimson Beast Tamer in Soul, Power +3,000."),
  placed("draw 1 and move a hand card to Soul.", P),
);
add(
  [3033, 3059],
  auto(
    A,
    "retired",
    "When retired, you may pay COST [discard 1] to call up to one copy from deck. Shuffle.",
  ),
);
add(
  3036,
  boosted("with at least two grade 3 units, Power +3,000 this battle."),
);
add(
  3038,
  boosted(
    "with at least 6 in Soul, draw 1 and put a hand card under the deck.",
  ),
);
add(3040, placed("look at your top card and put it back."));
add(
  [3041, 3042],
  auto(
    A,
    "drive",
    "When your drive check reveals a grade 3 unit, Stand this Ally.",
  ),
);
add(
  [3043, 3050, 3057],
  auto(P, "Ally placement", "When you call an Ally, you may Essence 1."),
);
add([3049, 3056, 3063], boostSoul);
add([3051, 3071, 3076], hit("you may Essence 1."));
add(
  3064,
  onRide("When ridden by Knight of Godly Speed, Galahad, you may Essence 2."),
);
add(
  [3070, 3072],
  attack("with at least 6 in Soul, draw 1 and put a hand card under the deck."),
);
add(
  3074,
  auto(
    "Guardian",
    "guard",
    "With at least 6 in Soul, Shield +5,000 this battle.",
  ),
);
add(3080, attack("your Persona gets Power +2,000 this turn.", A));
export const chains = [
  [4026, 4048, 4024, 4001, 4043],
  [4031, 4056, 4012, 4004, 4055],
  [4037, 4064, 4016, 4005, 4062],
  [4039, 4072, 4018, 4006, 4071],
  [4041, 4077, 4019, 4008, 4075],
];
export const soulBonus = new Map<number, [number, number]>();
function link(key: number, prev: number, n = 1) {
  soulBonus.set(key, [prev, n]);
  add(
    key,
    cont(
      P,
      "With " +
        (names.get(prev) ?? "Dragonic Overlord") +
        " in Soul, Power +" +
        n +
        ",000.",
    ),
  );
}
for (const [a, b, c, d, e] of chains) {
  link(b, a, 2);
  link(c, b);
  link(d, c);
  add(
    a,
    onRide(
      "When ridden by " +
        names.get(b) +
        ", find up to 1 " +
        names.get(c) +
        " in your deck for your hand, then shuffle.",
    ),
  );
  add(
    b,
    placed(
      "you may pay COST [discard a grade 3] to find up to 1 " +
        names.get(d) +
        " in deck for your hand, then shuffle.",
      A,
    ),
  );
  add(
    e,
    cont(
      F,
      "Power −5,000 unless your Persona is " +
        names.get(c) +
        " or " +
        names.get(d) +
        ".",
    ),
    attack("Power +2,000 this battle."),
  );
}
add(
  4001,
  act(
    P,
    "COST [Flip 2 and retire 3 Allies]. Power +10,000 and Critical +1 this turn.",
  ),
);
add(
  4002,
  placed(
    "you may pay COST [Flip 2] to call up to 1 grade 1 or lower unit from deck in this column. Shuffle.",
  ),
);
add(4003, placed("you may pay COST [Flip 1 and discard 1] to draw 2.", A));
add(
  4005,
  personaHit(
    "you may pay COST [Flip 2 and retire 2 Allies] to retire up to two grade 0 or 1 opposing Allies.",
    P,
  ),
);
add(
  4006,
  act(
    P,
    "COST [Flip 2]. For this turn, each hit on a Persona lets you retire up to 2 opposing Allies.",
  ),
);
for (const [key, g] of [
  [4007, 1],
  [4074, 0],
])
  add(
    key,
    auto(
      A,
      "boost hit",
      "When the boosted attack hits a Persona, you may retire an enemy grade " +
        g +
        " Ally. If you do, shuffle this unit into deck at turn end.",
    ),
  );
add(
  4008,
  personaHit(
    "you may pay COST [Flip 2 and discard 2]. Stand this column and lose Twin Drive this turn.",
    P,
  ),
);
add(
  4009,
  auto(
    P,
    "drive",
    "For each card revealed in your drive checks, this unit gets Power +2,000 this battle.",
  ),
);
add(4010, attack("against a Persona, Power +2,000 this battle.", A));
add(
  4013,
  placed(
    "you may pay COST [Flip 2] to give another unit Power +4,000 this turn.",
    A,
  ),
);
add(
  4015,
  auto(
    A,
    "Persona hit",
    "When your Persona hits, you may pay COST [Rest 4 Allies] to Stand your Persona.",
  ),
);
add(4016, personaHit("an enemy Ally skips its next Stand phase.", P));
add(4018, attack("against a Persona, Power +2,000 this battle.", P));
add(4019, personaHit("Counter Flip 1.", P));
add(4020, cont(P, "On your turn, Power +1,000 per Snogal or Brugal Ally."));
add(
  [4020, 4042],
  placed(
    "you may pay COST [discard 1] to call a Snogal or Brugal from deck. Shuffle.",
  ),
);
add(4021, act(F, "COST [Flip 2]. Power +4,000 this turn."));
add(
  [4022, 4033],
  placed(
    "reveal the top card of your deck. If it is a unit, call it. Otherwise, shuffle your deck.",
  ),
);
add(4024, placed("you may pay COST [Flip 2] to retire 1 enemy Ally.", P));
add([4025, 5056, 6012], personaHit("Counter Flip 1."));
add(
  [4030, 6009],
  act(A, "COST [Rest this Ally]. Another unit gets Power +2,000 this turn."),
);
add(
  4032,
  act(
    F,
    "COST [Vent 8 and Flip 5]. All opposing Allies skip their next Stand phase.",
  ),
);
add([4034, 5010, 5017], flipDraw);
add(
  4035,
  auto("Guardian", "guard", "When guarding, Rest an opposing grade 0 Ally."),
);
add(
  4036,
  auto(
    A,
    "boost hit",
    "When the boosted attack hits a Persona, you may pay COST [Flip 1]. An enemy Ally skips its next Stand phase.",
  ),
);
for (const [key, condition] of [
  [4038, "at most two opposing Allies"],
  [4057, "4 or more damage"],
  [4065, "all enemy units Rested"],
  [5042, "6 or more in Soul"],
  [5058, "more hand cards than your opponent"],
] as const)
  add(
    key,
    boosted(
      "your Persona with " + condition + ", add Power +4,000 this battle.",
    ),
  );
add(
  4040,
  hit("you may pay COST [Vent 3] to draw 1."),
  auto(P, "boosted", "While boosted, Power +3,000 this battle."),
);
add([4044, 5044, 7020], intercept);
add([4046, 5048], act(F, "COST [Rest this unit and discard 1]. Draw 1."));
add(4047, boosted("Blaster Dark, add Power +4,000 this battle."));
add([4054, 4070, 5063], personaHit("one unit gets Power +3,000 this turn."));
add(
  4063,
  cont(F, "On your turn, Power +3,000 while all enemy units are Rested."),
);
add(
  4076,
  auto(
    A,
    "Stand",
    "When this Ally Stands in your battle phase, Power +3,000 this turn.",
  ),
);
add(
  4078,
  auto(
    A,
    "boost hit",
    "When the boosted Persona hits a Persona, Counter Flip 1.",
  ),
);
add(
  4080,
  auto(
    A,
    "boost hit",
    "When the boosted attack hits a Persona, you may Counter Flip 1. If you do, shuffle this Ally into deck at turn end.",
  ),
);
add(
  [4081, 4082],
  cont(A, "On your turn, Power +1,000 per other unit with this name."),
);
add([4082, 5016, 5026, 5034, 6020, 6033, 7014, 7034], starter);
add([5001, 5004, 5005, 5009, 6002], conditional);
add(
  5001,
  auto(
    P,
    "attacked",
    "At guard start when attacked, you may pay COST [Flip 1 and discard another copy]. The attacker loses 10,000 Power this battle.",
  ),
);
add(
  5002,
  cont(
    P,
    "With Blaster Blade and Blaster Dark in Soul, Power +2,000 and Critical +1.",
  ),
  attack(
    "you may move a Blaster Blade and Blaster Dark Ally to Soul for Power +10,000 this battle.",
    P,
  ),
);
add(
  5003,
  placed(
    "you may pay COST [Flip 2] to call up to 1 grade 2 or lower Blaster from deck. Shuffle.",
  ),
);
link(5004, 4001, 2);
link(5005, 4, 2);
add(
  5004,
  attack(
    "you may pay COST [Flip 3 and discard another copy] for Power +10,000 and Critical +1 this turn.",
    P,
  ),
);
add(
  5005,
  hit(
    "you may pay COST [Flip 2 and discard another copy] to Stand this unit.",
    P,
  ),
);
add(
  5006,
  auto(
    A,
    "Stand",
    "When this Ally Stands during your battle phase, Stand the other Ally in its column.",
  ),
);
add([5007, 5008], cont(P, "With at least 8 in Soul, Power +1,000."));
add(
  5007,
  attack(
    "with at least 6 in Soul, you may pay COST [Flip 2]. Give up to 2 Allies Power +3,000 each this turn.",
    P,
  ),
);
add(5008, placed("you may pay COST [Flip 2] to call a unit from Soul.", P));
add(
  5009,
  personaHit(
    "you may pay COST [Flip 1 and discard another copy]. Look at up to 5 cards from the top of your deck. Call up to 2 of them to distinct circles, then shuffle.",
    P,
  ),
);
add(
  [5012, 5028, 5033],
  placed(
    "you may pay COST [Flip 1] to call a copy from deck. Shuffle. Put that Ally under your deck at turn end.",
  ),
);
add(
  [5014, 5015, 5018],
  attack("with a Blaster Persona, Power +3,000 this battle.", A),
);
add(
  5016,
  auto(
    A,
    "boost hit",
    "When a Blaster you boosted hits, you may move this Ally to Soul. Find up to 1 Blaster in deck for your hand and shuffle.",
  ),
);
add(
  5019,
  placed(
    "with at least 6 in Soul, bind a random opposing hand card face down until turn end.",
  ),
);
add(5020, placed("you may Rest both Allies in this column to draw 1.", A));
add(5021, attack("against a Persona, Power +2,000 this battle."));
export const genes: Record<number, number> = {
  5022: 5043,
  5026: 5049,
  5043: 5022,
  5049: 5043,
};
for (const [k, to] of Object.entries(genes))
  add(
    +k,
    personaHit(
      "you may return this unit to deck and call up to " +
        (+k === 5022 ? "2 copies" : "1 copy") +
        " of " +
        names.get(to) +
        " Rested on separate circles. Shuffle.",
      A,
    ),
  );
add(
  5023,
  personaHit("you may pay COST [Flip 2] to Stand 1 Ally.", P),
  personaHit("you may pay COST [Flip 2] to Stand 1 grade 1 or lower Ally.", A),
);
add(5025, attack("with 4 or more units, Power +3,000 this battle."));
add(
  5027,
  auto(P, "start of Main", "At Main start, Essence 1 and Counter Flip 1."),
  hit("you may pay COST [Vent 8 and Flip 5] to Stand all your units."),
);
add(5030, personaHit("you may return this Ally to hand.", A));
add(
  [5031, 5032],
  personaHit(
    "look at up to 5 cards from the top of your deck for up to 1 Mandala Lord. Reveal it for your hand, then bottom the rest in any order.",
  ),
);
add(
  5034,
  act(
    A,
    "Put this unit under the deck to call up to 1 from hand. Return that Ally to hand at turn end.",
  ),
);
add(
  [5035, 5045],
  placed(
    "reveal the top card of your deck. If it is a grade 1 or 2 unit, call it. Otherwise, shuffle your deck.",
  ),
);
add(
  5036,
  hit("you may pay COST [Vent 8 and Flip 5] to retire every enemy Ally."),
);
add(
  5037,
  boosted("a Blaster, you may pay COST [Vent 1] for Power +6,000 this battle."),
);
add(5038, attack("with an Overlord Persona, Power +3,000 this battle.", A));
add(
  5039,
  boosted(
    "an Overlord, you may pay COST [Vent 1] for Power +6,000 this battle.",
  ),
);
add(
  5040,
  auto(
    A,
    "retirement",
    "During your Main, each enemy Ally retired gives Power +5,000 this turn.",
  ),
);
add([5041, 7025], transfer);
add(5047, act(F, "COST [Flip 1]. Power +1,000 this turn."));
add(5050, boosted("Iris Knight, add Power +4,000 this battle."));
add(
  [5055, 5065, 5077],
  act(A, "Move this unit to Soul to give up to 1 unit Power +3,000 this turn."),
);
add([5062, 5082], act(A, "Move this unit to Soul. You may Counter Flip 1."));
add(
  [5064, 5066, 5070, 5081],
  placed("you may put a card from hand into Soul."),
);
add(
  5067,
  act(
    A,
    "COST [Flip 1 and retire 2 Allies]. Find up to 1 Phantom Blaster Overlord for your hand and shuffle.",
  ),
);
add(5069, attack("with at least 6 in Soul, Power +3,000 this battle.", A));
add(
  5072,
  act(
    A,
    "COST [Flip 1 and retire 2 Allies]. Find up to 1 Dragonic Overlord the End for your hand and shuffle.",
  ),
);
add(
  5073,
  auto(P, "Rest", "Each time an Ally becomes Rested, Power +1,000 this turn."),
);
add(5074, act(A, "COST [Flip 1]. Stand this unit."));
add(5076, personaHit("one unit gets Power +3,000 this turn.", A));
add(
  [5078, 5080],
  auto(
    "Guardian",
    "enters Drop",
    "When this guardian goes to Drop, you may Essence 2.",
  ),
);
add(5079, act(A, "Move this unit to Soul. You may Essence 1."));
add(
  6001,
  cont(F, "Power −2,000 without another Raizer on your field."),
  cont(P, "On your turn, Power +3,000 per Raizer in Soul."),
  cont(P, "On your turn with at least 4 Raizers in Soul, Critical +1."),
  placed("move every Raizer Ally into Soul.", P),
);
add(
  6002,
  auto(
    P,
    "enemy Ride",
    "At opposing Ride start, if their Persona is grade 3 or higher, they must discard 1 or give up their normal ride.",
  ),
);
for (const [k, n] of [
  [6003, 8],
  [6017, 6],
])
  add(
    k,
    cont(
      F,
      "On your turn with Battleraizer behind this unit, Power +" + n + ",000.",
    ),
  );
add(
  6004,
  restraint,
  act(F, "COST [Vent 3]. Ignore Restraint this turn."),
  cont(P, "On your turn, front Allies get Power +3,000."),
  placed("call a Chimera from Soul.", P),
);
add(
  6005,
  placed(
    "call up to 2 Machining units from Soul Rested on distinct circles. Gain their combined base Power this turn.",
    P,
  ),
);
add(
  6006,
  restraint,
  act(
    F,
    "COST [Flip 1 and move another Ally into Soul]. Ignore Restraint this turn.",
  ),
  cont(
    P,
    "On your turn without Allies, ignore Restraint and gain Power +10,000 and Critical +1.",
  ),
);
add(
  6007,
  auto(
    "Guardian",
    "guard",
    "When guarding against a grade 2 or lower Persona, the attack cannot hit.",
  ),
);
add(6008, attack("your opponent cannot intercept this battle."));
add(
  6010,
  attack("with more Allies than your opponent, Power +3,000 this battle."),
);
add(6011, attack("you may discard 1 for Power +5,000 this battle."));
add(
  6013,
  auto(
    "Guardian",
    "guard",
    "When guarding, you may pay COST [Flip 1] for Shield +5,000 this battle.",
  ),
);
add(
  6014,
  placed(
    "reveal the top card. Ride it if its grade matches your Persona, otherwise send it to Drop.",
    A,
  ),
);
add(
  6015,
  act(F, "COST [Vent 1 and retire another Ally]. Power +3,000 this turn."),
);
add(
  [6016, 6026],
  placed(
    "if this unit rode another unit, it may attack the back row this turn.",
    P,
  ),
);
add(
  6019,
  auto(
    A,
    "miss",
    "After your grade 2 or lower Persona misses, you may retire this Ally to Stand it.",
  ),
);
add(
  [6020, 6033],
  boosted(
    "add Power +3,000 this battle. Shuffle this Ally into deck at turn end.",
  ),
);
add(6021, placed("from Soul, Power +3,000 this turn.", A));
add(
  6025,
  auto(
    "Soul",
    "guard",
    "At guard start with no hand, you may call this card from Soul to guard.",
  ),
);
add(
  6027,
  cont(A, "Power +3,000 in front left with Right Arrester in front right."),
);
add(
  6028,
  cont(A, "Power +3,000 in front right with Left Arrester in front left."),
);
add(
  [6029, 6030],
  placed("with a Machining card in Soul, Power +3,000 this turn."),
);
add(6031, placed("Stand 1 Machining Ally.", A));
add(
  6034,
  cont(P, "Restraint. Cannot attack."),
  auto(P, "attacked", "Against an unboosted attack, Power +5,000 this battle."),
  onRide(
    "When another unit rides this unit, your Persona gets Power +5,000 and Critical +1 this turn.",
  ),
);
add(
  6035,
  auto(
    F,
    "other hit",
    "When another unit hits a Persona, Power +3,000 this turn.",
  ),
);
const concert = "On your turn with at least 4 Allies, Power +3,000.";
add([7001, 7003], cont(P, concert));
add(7012, cont(F, concert));
add(
  7001,
  auto(
    P,
    "start of Main",
    "At Main start, Essence 1, draw 1 and put a hand card under the deck.",
  ),
  personaHit(
    "you may pay COST [Vent 8 and Flip 5] to call up to 3 units from deck to distinct circles. Shuffle.",
  ),
);
link(7002, 7011);
link(7011, 7024);
link(7024, 7015);
add(
  7002,
  personaHit(
    "you may pay COST [Flip 2 and discard another copy]. Give up to 3 Allies Power +5,000 each this turn.",
    P,
  ),
);
add(7003, placed("return all Allies to hand.", P));
add(
  7004,
  placed(
    "choose a Pearl Sisters, Perla. Whenever she hits a Persona this turn, Essence 1 and draw 1.",
    A,
  ),
);
add(
  7005,
  personaHit("you may pay COST [Vent 1] to return another Ally to hand."),
);
add(
  [7006, 7017],
  auto(
    A,
    "returned",
    "When returned from the field to hand, you may pay COST [Flip 1] to Essence 1 and draw 1.",
  ),
);
add(7008, attack("you may pay COST [Flip 1] for Power +3,000 this battle."));
add(7009, hit("you may pay COST [Vent 2] to return an Ally to hand."));
add(
  7011,
  onRide(
    "When Top Idol, Riviere rides this unit with Mermaid Idol, Riviere in Soul, draw 1.",
  ),
);
add(
  7013,
  auto(
    A,
    "boost hit",
    "When the boosted attack hits a Persona, you may pay COST [Vent 2] to return a different Ally to hand.",
  ),
);
add(7014, act(A, "Move this unit to Soul and return an Ally to hand."));
add(
  7015,
  onRide(
    "When ridden by Mermaid Idol, Riviere, look at up to 7 cards from the top of your deck for up to 1 Super Idol or Top Idol Riviere. Reveal it for your hand and shuffle.",
  ),
  onRide(
    "When a unit other than Mermaid Idol, Riviere rides this unit, you may call this card from Soul.",
  ),
);
add(
  [7016, 7018],
  auto(
    P,
    "drive",
    "On a grade 3 drive, you may return 1 Ally to hand and call up to 1 from hand to an open circle.",
  ),
);
add([7019, 7026], placed("another unit gets Power +2,000 this turn.", A));
add(7022, placed("each player may draw 1."));
add(
  7024,
  onRide(
    "When Super Idol, Riviere rides this unit with Cadet Riviere in Soul, draw 1.",
  ),
);
for (const k of [7030, 7031, 7032, 7033])
  add(
    k,
    cont(
      A,
      "Power +3,000 with " +
        names.get(k === 7033 ? 7030 : k + 1) +
        " as an Ally.",
    ),
  );
add(
  7034,
  act(
    A,
    "COST [Flip 1 and move this unit to Soul]. Look at up to 5 cards from the top of your deck for up to 1 grade 3. Reveal it for your hand and shuffle.",
  ),
);
add(7035, placed("you may pay COST [Vent 2] to draw 1.", A));
