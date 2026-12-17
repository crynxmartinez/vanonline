import { expansionData } from "./expansion-data";
import { cardRaces } from "./card-races";
import { expansionRules, sentinels } from "./expansion-skills";
import { bt02Rules } from "./bt02-skills";
import { workbookSkills } from "./approved-catalog";
import { reviewedSkills } from "./review-spec";
import { describeSkill } from "./skill-spec";
import {
  checkEntry,
  validateG,
  legacyStats,
  nation,
  rules,
  type Eligibility,
} from "./legacy";
export { rules } from "./legacy";
import { practicePower } from "./training";
import { bt02Art } from "./bt02-art";
import { catalog, type Trigger } from "./index-set";
export const teams = ["Royal Paladin", "Kagero"] as const;
export type Team = (typeof teams)[number];
export interface Card {
  key: number;
  id: string;
}
export const packs: Record<
  Team,
  { nation: string; ride: number[]; units: [number, number][] }
> = {
  "Royal Paladin": {
    nation: "Keter Sanctuary",
    ride: [3, 42, 2, 1],
    units: [
      [12, 4],
      [45, 4],
      [46, 4],
      [47, 4],
      [11, 4],
      [42, 3],
      [43, 3],
      [44, 4],
      [2, 3],
      [21, 4],
      [41, 4],
      [1, 3],
      [9, 3],
      [10, 3],
    ],
  },
  Kagero: {
    nation: "Dragon Empire",
    ride: [16, 48, 14, 4],
    units: [
      [24, 4],
      [51, 4],
      [52, 4],
      [53, 4],
      [15, 4],
      [48, 3],
      [49, 3],
      [50, 4],
      [14, 3],
      [22, 4],
      [23, 4],
      [4, 3],
      [5, 3],
      [13, 3],
    ],
  },
};
export const number = (n: number) => (n * 1000).toLocaleString("en-US");
export const setOf = (key: number) =>
  ["BT01", "BT01", "BT02", "BT03", "BT04", "BT05", "EB01", "EB02"][
    Math.floor(key / 1000)
  ] ?? "BT01";
export const serial = (key: number) => {
  const set = setOf(key);
  return set + "/" + String(key % 1000).padStart(3, "0");
};
const values: Record<number, number> = {
  1: 10,
  2: 9,
  3: 4,
  4: 11,
  5: 10,
  9: 10,
  10: 9,
  11: 6,
  12: 4,
  13: 10,
  14: 9,
  15: 6,
  16: 5,
  21: 10,
  22: 10,
  23: 8,
  24: 5,
  41: 8,
  42: 8,
  43: 7,
  44: 6,
  45: 5,
  46: 5,
  47: 5,
  48: 8,
  49: 7,
  50: 6,
  51: 5,
  52: 5,
  53: 5,
};
// Skill identifiers are local and stable across replay frames.
export type Activation =
  | "approved"
  | "bladeCall"
  | "supply"
  | "insight"
  | "activate"
  | "mill"
  | "revive"
  | "rally"
  | "ascend"
  | "exchange"
  | "focus"
  | "fury"
  | "sweep"
  | "recruit"
  | "scout"
  | "search"
  | "retire"
  | "ignite"
  | "restore"
  | "vortex"
  | "cycle";
type Ability =
  | {
      timing: "AUTO" | "CONT" | "TRIG" | "PERSONA" | "STRIDE" | "DRESS";
      text: string;
    }
  | { timing: "ACT"; text: string; effect?: Activation };
const cont = (text: string): Ability => ({ timing: "CONT", text });
const auto = (text: string): Ability => ({ timing: "AUTO", text });
const act = (effect: Activation, text: string): Ability => ({
  timing: "ACT",
  effect,
  text,
});
const scout = auto(
  "When another unit rides this unit, you may call this card from your Soul to an Ally circle.",
);
const cycle = act(
  "cycle",
  "COST [Rest this unit & discard a card from your hand], and draw a card.",
);
const sentinel: Ability[] = [
  cont("Sentinel. Your deck may include up to four Sentinels in total."),
  auto(
    "When you guard with this card from hand, you may pay COST [discard another card from your hand]. If you do, the attacked unit cannot be hit this battle.",
  ),
];
const soul = auto(
  "At the beginning of your main phase, Essence 1, and this unit gets Power +2,000 until end of turn.",
);
const recycleBoost = auto(
  "When this unit boosts, the boosted unit gets Power +3,000 for that battle. At the start of your end phase, return this unit to your deck and shuffle.",
);
const rush = auto(
  "When this Ally attacks, you may pay COST [Vent 1]. If you do, it gets Power +5,000 for this battle and returns to your deck at the end of the battle. Then shuffle your deck.",
);
const freeze = auto(
  "When placed, you may pay COST [Flip 2]. If you do, choose one opposing Ally. It cannot Stand during your opponent’s next Stand phase.",
);
const refill = auto("When placed as an Ally, Counter Flip 1.");
const absorb = auto(
  "When this Guardian goes to your Drop, put it into your Soul.",
);
const sweep = auto(
  "When this unit’s attack hits, you may pay COST [Flip 5 & Vent 8]. If you do, retire all opposing Allies.",
);
const advantage = auto(
  "When this unit attacks with more cards in your hand than your opponent has in theirs, it gets Power +3,000 for that battle.",
);
const forcedDiscard =
  "if your hand is smaller than your opponent’s, you may pay COST [Flip 1]. If you do, your opponent chooses a card from their hand and discards it.";
const pair = (name: string) =>
  auto(
    "When this unit boosts “" +
      name +
      "”, the boosted unit gets Power +4,000 for that battle.",
  );
const abilities: Partial<Record<number, Ability[]>> = {
  1: [
    cont(
      "During your turn, this unit gets Power +2,000 for each of your Allies.",
    ),
    act(
      "recruit",
      "COST [Flip 3], search your deck for up to one grade 2 or lower unit, call it to an Ally circle, and shuffle your deck.",
    ),
  ],
  2: [
    auto(
      "When this unit is placed on your Persona circle, you may pay COST [Flip 2]. If you do, choose one of your opponent’s Allies, and retire it.",
    ),
    auto(
      "When this unit is placed on an Ally circle, you may pay COST [Flip 2]. If you do, choose one of your opponent’s grade 2 or greater Allies, and retire it.",
    ),
  ],
  3: [
    scout,
    act(
      "scout",
      "COST [Rest this unit], search your deck for up to one “Flogal” or “Future Knight, Llew”, call it to an Ally circle, and shuffle your deck.",
    ),
  ],
  4: [
    act(
      "ignite",
      "COST [Flip 3], and until end of turn, this unit gets Power +5,000, loses Twin Drive, and gets the following ability.\n[AUTO] When this unit’s attack hits an Ally, Stand this unit.",
    ),
  ],
  5: [
    act(
      "fury",
      "COST [Flip 4], and this unit gets Power +3,000 and Critical +1 until end of turn.",
    ),
    act(
      "restore",
      "COST [Vent 3 — one each of “Dragon Knight, Aleph”, “Embodiment of Armor, Bahr” and “Embodiment of Spear, Tahr”], and Counter Flip all.",
    ),
  ],
  6: [
    cont(
      "During your turn, if you have at least four cards in hand, this Persona gets Power +4,000.",
    ),
    auto(
      "At the start of your main phase, Essence 1. Look at the top card of your deck and put it on top or on the bottom.",
    ),
    auto(
      "When this unit’s attack hits, you may pay COST [Flip 5 & Vent 8]. If you do, draw up to five cards.",
    ),
  ],
  7: [
    auto(
      "When placed, look at the top card of your deck and put it on top or on the bottom.",
    ),
  ],
  8: [
    cont(
      "If this is your only unit on the field, this unit gets Power −2,000.",
    ),
    auto(
      "When this Persona’s drive check reveals a grade 3 unit, Stand one of your Allies.",
    ),
  ],
  9: [soul, sweep],
  10: [
    act(
      "focus",
      "If you have a “Blaster Blade” in your Soul, COST [Flip 2], and this unit gets Power +5,000 and Critical +1 until end of turn.",
    ),
    act(
      "exchange",
      "COST [reveal this card and put it on top of your deck], search your deck for up to one “Blaster Blade”, reveal it, put it into your hand, and shuffle your deck.",
    ),
  ],
  11: sentinel,
  12: [
    act(
      "ascend",
      "If your Persona is grade 1, COST [Flip 1 & put one of your “Future Knight, Llew”, one of your “Barcgal” and one of your “Flogal” into your Soul], search your deck for up to one “Blaster Blade”, ride it, and shuffle your deck.",
    ),
  ],
  13: [
    soul,
    act(
      "vortex",
      "COST [Flip 5 & Vent 8], choose up to three of your opponent’s Allies, and retire them.",
    ),
  ],
  14: [
    act(
      "ascend",
      "COST [Flip 1 & put one “Embodiment of Armor, Bahr” and one “Embodiment of Spear, Tahr” from your Ally circles into your Soul], search your deck for up to one “Embodiment of Victory, Aleph”, ride it, and shuffle your deck.",
    ),
  ],
  15: sentinel,
  16: [
    scout,
    act(
      "search",
      "COST [Flip 1 & retire this unit], search your deck for up to one grade 1 or lower unit, reveal it, put it into your hand, and shuffle your deck.",
    ),
  ],
  17: [
    auto(
      "When this unit’s attack hits, you may pay COST [Flip 2] to draw one card.",
    ),
  ],
  18: [
    auto(
      "When this unit attacks with at least four cards in your hand, it gets Power +3,000 for that battle.",
    ),
  ],
  20: [
    cont(
      "If this is your only unit on the field, this unit gets Power −2,000.",
    ),
    rush,
  ],
  23: [
    cont(
      "If this unit is in your front row, it can also attack your opponent’s back row Ally in the same column.",
    ),
  ],
  25: [
    auto(
      "When this Persona’s attack hits, you may pay COST [Flip 2]. If you do, draw two cards, return one card from your hand to your deck and shuffle.",
    ),
    auto(
      "When this Ally’s attack hits, you may pay COST [Flip 2] to draw one card.",
    ),
  ],
  27: [scout, recycleBoost],
  28: [
    auto("At the start of your main phase, Essence 1, then Counter Flip 1."),
    auto(
      "When this unit’s attack hits, you may pay COST [Flip 5 & Vent 8]. If you do, Stand all your units.",
    ),
  ],
  29: [
    auto("When this unit is boosted, it gets Power +5,000 until end of turn."),
  ],
  31: [pair("King of Sword")],
  32: [scout, recycleBoost],
  33: [
    auto("When this Persona attacks, it gets Power +5,000 for that battle."),
    auto(
      "When this unit attacks, retire one of your Allies. If you do, this unit gets Power +5,000 until end of turn.",
    ),
  ],
  34: [
    auto(
      "When this Ally goes to your Drop, you may pay COST [Flip 1]. If you do, search your deck for up to one “Ironclad Dragon, Shieldon”, reveal it, add it to hand and shuffle.",
    ),
  ],
  35: [
    auto(
      "When this Persona attacks with more cards in your hand than your opponent has in theirs, it gets Power +3,000 for that battle.",
    ),
    auto(
      "When this unit’s attack hits, you may pay COST [Flip 1]. If you do, your opponent chooses a card from their hand and discards it.",
    ),
  ],
  36: [soul, sweep],
  37: [
    act(
      "revive",
      "If your Persona is grade 2, COST [Flip 3], and ride this card from your Drop.",
    ),
  ],
  39: [
    cont(
      "During your turn, if all opposing units are resting, this Persona gets Power +3,000.",
    ),
    freeze,
  ],
  41: [advantage],
  43: [cycle],
  44: [pair("Blaster Blade")],
  49: [cycle],
  61: [cycle],
  19: sentinel,
  50: [pair("Wyvern Strike, Tejas")],
  55: [
    auto(
      "When this unit boosts your Persona with at least four cards in your hand, your Persona gets Power +4,000 for that battle.",
    ),
  ],
  59: [refill],
  62: [refill],
  68: [advantage],
  69: [auto("When an attack boosted by this unit hits, " + forcedDiscard)],
  70: [
    auto(
      "When placed as a Guardian, if you have fewer cards in hand than your opponent, you may pay COST [Flip 1]. If you do, your opponent chooses a card from their hand and discards it.",
    ),
  ],
  71: [auto("When this unit’s attack hits, you may Essence 1.")],
  72: [pair("Blue Dust")],
  73: [absorb],
  74: [rush],
  76: [absorb],
  78: [
    scout,
    act(
      "mill",
      "COST [put this Ally into your Soul], and send the top three cards of your deck to your Drop.",
    ),
  ],
  79: [freeze],
};
const triggerText: Record<Trigger, string> = {
  Front: "All of your front row units get Power +5,000 until end of turn.",
  Critical:
    "Choose one of your units, and it gets Critical +1 until end of turn.",
  Stand:
    "Choose one of your units. If it is an Ally, Stand it. The chosen unit cannot perform drive checks for the rest of this turn.",
  Draw: "Draw a card.",
  Heal: "If you have as many or more cards in your Damage Zone as your opponent, choose a card from your Damage Zone, and heal it.",
};
function identify(key: number, skills: Ability[]) {
  return skills.map((skill, index) => ({
    ...skill,
    ...describeSkill(
      key,
      index,
      skill.timing,
      skill.timing === "ACT" ? skill.effect : undefined,
    ),
  }));
}
function defineCard(
  key: number,
  name: string,
  grade: number,
  clan: string,
  trigger?: Trigger,
  printedPower?: number,
) {
  const sentinel =
    sentinels.includes(key) || [11, 15, 19, 2010, 2014, 2019].includes(key);
  const power = printedPower ?? values[key] ?? practicePower[key];
  const guard =
    sentinel || grade === 3 ? 0 : grade === 0 && trigger !== "Draw" ? 10 : 5;
  const skills: Ability[] = [...(abilities[key] ?? [])];
  if (trigger)
    skills.push({
      timing: "TRIG",
      text:
        trigger === "Front"
          ? triggerText.Front
          : "Choose one of your units, and it gets Power +5,000 until end of turn. " +
            triggerText[trigger],
    });
  const previousSkills=reviewedSkills(key) ?? [
      ...(bt02Rules[key] ?? expansionRules[key] ?? []).map((a, i) => ({
        ...a, id: key + "." + a.timing + "." + i,
      })),
      ...identify(key, skills),
    ];
  return {
    key,
    name,
    race: cardRaces[key],
    // Legacy Prem also counts Archbird (a High Beast) for Dinosaur skills.
    dinosaur: cardRaces[key] === "Dinodragon" || key === 3017,
    clan,
    nation: nation(clan),
    grade,
    trigger,
    ...legacyStats({ era: "Original", grade, power, guard }),
    personaRide: false,
    gUnit: false,
    gb: undefined as number | undefined,
    mechanic: undefined as
      | "leader"
      | "stride"
      | "guardian"
      | "order"
      | "blitz"
      | "partner"
      | "dress"
      | "rally"
      | undefined,
    drive: grade === 3 ? 2 : 1,
    legacySkills: identify(key, skills),
    previousSkills,
    prePersonaSkills: workbookSkills(key,false) ?? previousSkills,
    preSupportSkills: workbookSkills(key,true,false) ?? previousSkills,
    preChainSkills: workbookSkills(key,true,true,false) ?? previousSkills,
    skills: workbookSkills(key) ?? previousSkills,
    sentinel,
    playable: grade === 3 || Number.isFinite(power),
    practice: !(key in values),
  };
}
export const cards = Object.fromEntries([
  ...catalog.map((entry) => [entry[0], defineCard(...entry)] as const),
  ...[...bt02Art, ...expansionData].map(
    ([key, name, grade, clan, power, trigger]) =>
      [key, defineCard(key, name, grade, clan, trigger, power)] as const,
  ),
]);
export const info = (card: Pick<Card, "key">) => cards[card.key];
// Select by recorded generation so the old command streams remain deterministic.
// One usage key for both the engine and public skill inspections.
export function skillUsageKey(c: Card, a:{id:string,timing:string,byName?:boolean}, shared = a.byName) {
  if (!shared) return c.id + "/" + a.id;
  const d = info(c);
  if (c.key === 4003 || c.key === 7017) return d.name + "/name.AUTO.0";
  return d.name + "/name." + a.timing + "." + d.skills.findIndex(x => x.id === a.id);
}

export function skillsFor(card: Pick<Card,"key">, reviewed: boolean, approved = true, personaSet = true, supportSet = personaSet, chainSet = supportSet) {
  const d=info(card);
  if (!reviewed && card.key<=27) return d.legacySkills;
  if (d.mechanic) return d.skills;
  if (!approved) return d.previousSkills;
  if (!personaSet) return d.prePersonaSkills;
  return !supportSet ? d.preSupportSkills : chainSet ? d.skills : d.preChainSkills;
}
const normalized = (text: string) => text
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/\s*\/\s*/g, "/")
      .replace(/[,\s“”"\[\]]+/g, " ")
      .trim();
const cardSearch = new Map<number,string[]>();
export function matchesCard(card: Pick<Card, "key">, query: string) {
  const term=normalized(query);
  if (!term) return true;
  let fields=cardSearch.get(card.key);
  if (!fields) {
    const c=info(card);
    fields=[c.name+" "+serial(card.key), [c.race, c.clan, c.nation].join("/"),
      ...(c.dinosaur ? ["Dinosaur"] : []), ...c.skills.map(a=>a.text)].map(normalized);
    cardSearch.set(card.key,fields);
  }
  return fields.some(field=>field.includes(term));
}
export function isOrder(card: Card) {
  const action = info(card)?.mechanic;
  return action === "order" || action === "blitz";
}
export function validateFormat(
  team: Team,
  pack = packs[team],
  gDeck: Eligibility[] = [],
) {
  // The starter key only supplies a default list. Each list declares its own nation.
  validateG(pack.nation, gDeck);
  const total = new Map<string, number>();
  let main = 0,
    triggers = 0,
    heal = 0,
    sentinels = 0;
  if (
    pack.ride.length !== rules.rides ||
    pack.ride.some(
      (key, i) => info({ key })?.grade !== i || isOrder({ key, id: "" }),
    )
  )
    throw Error("Ride · expected 4 units in grade order 0–3");
  for (const { k, n, zone } of deckEntries(pack)) {
    const c = info({ key: k });
    if (!c || !Number.isInteger(n) || n <= 0)
      throw Error(zone + " · Invalid entry " + k);
    checkEntry(pack.nation, c, zone);
    const copies = (total.get(c.name) ?? 0) + n;
    if (copies > rules.limit)
      throw Error(zone + " · Too many copies of " + c.name);
    total.set(c.name, copies);
    main += n;
    if (c.trigger) triggers += n;
    if (c.trigger === "Heal") heal += n;
    if (c.sentinel) sentinels += n;
  }
  if (main !== rules.main + rules.rides)
    throw Error("Main · expected 50 cards");
  if (triggers !== rules.triggers)
    throw Error("Main + Ride · expected 16 triggers");
  if (heal > rules.heals) throw Error("Main + Ride · maximum four Heals");
  if (sentinels > rules.sentinels)
    throw Error("Main + Ride · maximum four Sentinels");
}
function deckEntries(pack: (typeof packs)[Team]) {
  return [
    ...pack.units.map(([k, n]) => ({ k, n, zone: "Main" })),
    ...pack.ride.map((k) => ({ k, n: 1, zone: "Ride" })),
  ];
}
export function validate(
  team: Team,
  pack = packs[team],
  gDeck: Eligibility[] = [],
) {
  validateFormat(team, pack, gDeck);
  for (const { k, zone } of deckEntries(pack)) {
    const c = info({ key: k });
    if (!c.playable || !Number.isFinite(c.power))
      throw Error(`${zone} · ${c.name} (${serial(k)}) · Unsupported card`);
  }
  for (const c of gDeck) {
    const g = c.key === undefined ? undefined : cards[c.key];
    if (
      !g?.gUnit ||
      !g.playable ||
      g.name !== c.name ||
      g.clan !== c.clan ||
      g.gb !== c.gb
    )
      throw Error("G · " + c.name + " · Unsupported card");
  }
}
