import type { Zone } from "./skill-spec";

// Legacy Prem adaptations. Nation tests include other clans in the same nation.
// Card numbers are the base printings from expansion 6 in the English gallery.
export { auto, act, cont, sentinel, starter, charge, intercept };
function rule(
  timing: "AUTO" | "CONT" | "ACT",
  zone: Zone,
  when: string,
  text: string,
  target = "self",
  duration = "instant",
) {
  const cost = text.match(/COST \[([^\]]+)\]/)?.[1] ?? "none";
  return {
    timing,
    zone,
    when,
    text,
    target,
    duration,
    cost,
    limit: "none" as const,
  };
}
const auto = (
  zone: Zone,
  when: string,
  text: string,
  target?: string,
  duration?: string,
) => ({
  ...rule("AUTO", zone, when, text, target, duration),
  timing: "AUTO" as const,
});
const cont = (zone: Zone, text: string) => ({
  ...rule("CONT", zone, "while active", text, "as specified", "continuous"),
  timing: "CONT" as const,
});
const act = (zone: Zone, text: string, target?: string, duration?: string) => ({
  ...rule("ACT", zone, "Main", text, target, duration),
  timing: "ACT" as const,
  effect: "activate" as const,
});
const sentinel = [
  cont("Deck", "Sentinel. Your deck may have up to four Sentinels in total."),
  auto(
    "Guardian",
    "on guard",
    "When you guard with this card from hand, you may pay COST [discard another card from your hand]. If you do, the attacked unit cannot be hit this battle.",
    "defended unit",
    "battle",
  ),
];
const charge = auto(
  "Persona",
  "start of Main",
  "At the start of your main phase, Essence 1. This unit gets Power +2,000 until end of turn.",
  "self",
  "turn",
);
const starter = auto(
  "Persona",
  "when ridden",
  "When another unit rides this unit, you may call this card from Soul to an Ally circle.",
);
const refund = auto(
  "Ally",
  "enters Drop",
  "When this Ally goes to Drop, you may pay COST [Flip 1] to return this card to hand.",
);
const intercept = auto(
  "Ally",
  "intercept",
  "When this unit intercepts, it gets Shield +5,000 for this battle.",
  "self",
  "battle",
);
const growth = auto(
  "Field",
  "opposing Ally enters Drop",
  "During your main phase, each opposing Ally sent from the field to Drop gives this unit Power +3,000 until end of turn.",
  "self",
  "turn",
);
const soulGrowth = auto(
  "Ally",
  "card enters Soul",
  "During your main phase, this Ally gets Power +3,000 until end of turn for each card that enters your Soul.",
  "self",
  "turn",
);
const boosted = auto(
  "Persona",
  "boosted",
  "When this unit is boosted, this unit gets Power +3,000 for this battle.",
  "self",
  "battle",
);
const cycle = auto(
  "Ally",
  "on call",
  "When called, you may pay COST [Vent 2] to draw a card.",
);
const rise = auto(
  "Ally",
  "boosted attack hits",
  "When an attack boosted by this Ally hits, Stand this Ally.",
);
const rush = auto(
  "Field",
  "on attack",
  "When this unit attacks, you may pay COST [Vent 1]. If you do, this unit gets Power +3,000 for this battle.",
  "self",
  "battle",
);
const refill = act(
  "Ally",
  "COST [put this Ally into Soul], then you may Counter Flip 1.",
  "damage",
);
const draw = act(
  "Ally",
  "COST [put this Ally into Soul], then draw up to one card.",
);
const power = act(
  "Field",
  "COST [Flip 1]. This unit gets Power +1,000 until end of turn.",
  "self",
  "turn",
);
const experiment = (cost: string) =>
  act(
    cost === "Flip 2" ? "Field" : "Ally",
    "COST [" +
      cost +
      "]. Give one of your Allies Power +4,000 until end of turn. Retire it at the start of your end phase.",
    "own Ally",
    "turn",
  );
const retire = (grade: number) =>
  act(
    "Ally",
    "COST [Flip 1 & put this Ally into Soul]. Retire up to one opposing grade " +
      grade +
      " Ally.",
    "opposing Ally",
  );
const revive = (grade: string) =>
  act(
    "Drop",
    "COST [Flip 1 & retire one of your " +
      grade +
      "Allies]. Call this card from Drop.",
    "Ally circle",
  );
const reveal = (grades: string) =>
  auto(
    "Field",
    "on placement",
    "When placed, reveal your top card. If it is a " +
      grades +
      "unit, call it. Otherwise, shuffle your deck.",
    "deck",
  );
const mill = "send the top two cards of your deck to Drop";
type Rule = ReturnType<typeof act | typeof auto | typeof cont>;
export const bt02Rules: Record<number, Rule[]> = {
  2001: [
    cont(
      "Field",
      "If this is your only unit on the field, this unit gets Power −2,000.",
    ),
    auto(
      "Ally",
      "attack hits",
      "When this Ally hits, you may pay COST [put this Ally into Soul]. Call up to one unit from hand.",
      "hand",
    ),
  ],
  2002: [
    act(
      "Drop",
      "If your Persona is grade 2 or higher, COST [put your Samurai Spirit and Knight Spirit Allies into Soul]. Ride this card from Drop.",
    ),
  ],
  2003: [
    auto(
      "Field",
      "on attack",
      "When this unit attacks, you may pay COST [" +
        mill +
        "] for Power +2,000 this battle.",
      "self",
      "battle",
    ),
  ],
  2004: [
    auto(
      "Persona",
      "on attack",
      "When attacking a Persona, this unit gets Power +3,000 this battle.",
      "self",
      "battle",
    ),
    auto(
      "Persona",
      "on ride",
      "When placed, you may pay COST [Vent 5]. Choose up to three of your Allies. Each gets Power +5,000 until end of turn.",
      "distinct Allies",
      "turn",
    ),
  ],
  2005: [
    growth,
    act("Persona", "COST [Vent 5]. Retire an opposing Ally.", "opposing Ally"),
  ],
  2006: [
    cont("Persona", "During your turn, opposing Allies cannot intercept."),
  ],
  2007: [
    cont(
      "Persona",
      "During your turn, this unit gets Power +3,000 if your Soul is empty.",
    ),
    auto(
      "Persona",
      "on ride",
      "When placed with one or fewer cards in Soul, you may pay COST [Flip 2] to draw up to two cards.",
    ),
  ],
  2008: [
    auto(
      "Persona",
      "hits Persona",
      "When this attack hits a Persona, you may pay COST [Flip 2] to Stand one of your Allies.",
      "Ally",
    ),
    auto(
      "Ally",
      "hits Persona",
      "When this attack hits a Persona, you may pay COST [Flip 2] to Stand one of your grade 1 or lower Allies.",
      "Ally",
    ),
  ],
  2009: [
    auto(
      "Persona",
      "drive check",
      "When your drive check reveals a grade 3 unit, you may call it to an open Ally circle.",
      "check",
    ),
    boosted,
  ],
  2010: sentinel,
  2011: [
    charge,
    act(
      "Field",
      "COST [Vent 8 & Flip 5]. Call up to five units from Drop to separate Ally circles.",
      "Drop",
    ),
  ],
  2012: [
    auto(
      "Field",
      "on placement",
      "When placed, you may pay COST [Flip 2] to call a unit from Drop.",
      "Drop",
    ),
  ],
  2013: [
    cont(
      "Persona",
      "During your turn, this unit gets Power +3,000 if Captain Nightmist is in your Drop.",
    ),
    revive("grade 1 or higher "),
  ],
  2014: sentinel,
  2015: [soulGrowth],
  2016: [growth],
  2017: [
    cont(
      "Field",
      "When this unit attacks, your opponent cannot normal call grade 0 Guardians this battle.",
    ),
  ],
  2018: [
    auto(
      "Field",
      "attack hits",
      "When this unit’s attack hits, you may pay COST [Flip 2] to draw a card.",
    ),
  ],
  2019: sentinel,
  2020: [
    auto(
      "Field",
      "attack hits",
      "When this unit hits, you may pay COST [Vent 2] to return one of your Allies to your hand.",
      "own Ally",
    ),
  ],
  2021: [
    charge,
    auto(
      "Field",
      "attack hits",
      "When this unit hits, you may pay COST [Vent 8 & Flip 5]. Look at up to five cards from the top of your deck. Call any number of units among them to separate Ally circles, then shuffle.",
      "deck",
    ),
  ],
  2023: [
    auto(
      "Ally",
      "boost Persona",
      "When this Ally boosts your Persona, you may pay COST [Flip 2 & put a card from hand into Soul]. Search your deck for up to one unit, call it to an open Ally circle, then shuffle.",
      "deck",
    ),
  ],
  2024: [
    starter,
    act(
      "Ally",
      "COST [Flip 1 & retire this Ally]. Search your deck for up to one grade 1 or lower unit. Reveal it, add it to hand, then shuffle.",
      "deck",
    ),
  ],
  2025: [cycle],
  2026: [
    auto(
      "Guardian",
      "on guard",
      "When placed as a Guardian, search your deck for up to one unit, put it in Drop, then shuffle.",
      "deck",
    ),
  ],
  2027: [reveal("")],
  2028: [soulGrowth],
  2029: [
    auto(
      "Field",
      "on placement",
      "When placed, you may pay COST [Flip 2]. Search your deck for up to one High Beast, call it, then shuffle.",
      "deck",
    ),
  ],
  2030: [
    act(
      "Ally",
      "COST [Flip 1 & put this Ally into Soul]. Search your deck for up to one Soul Saver Dragon. Reveal it, add it to hand, then shuffle.",
      "deck",
    ),
  ],
  2031: [
    act(
      "Persona",
      "COST [Flip 1 & put your Iron Tail Dragon and Gattling Claw Dragon Allies into Soul]. Search your deck for up to one Blazing Flare Dragon, ride it, then shuffle.",
      "deck",
    ),
  ],
  2032: [retire(1)],
  2033: [cycle],
  2034: [refund],
  2035: [starter, refund],
  2037: [cycle],
  2038: [
    auto(
      "Field",
      "attack hits",
      "When this unit’s attack hits, you may pay COST [Vent 3] to draw a card.",
    ),
    boosted,
  ],
  2039: [experiment("Flip 2")],
  2041: [intercept],
  2042: [reveal("grade 1 or 2 ")],
  2043: [rush],
  2044: [rise],
  2048: [refill],
  2049: [intercept],
  2050: [revive("")],
  2051: [
    auto(
      "Ally",
      "boost Persona",
      "When this Ally boosts your Persona, you may pay COST [" +
        mill +
        "]. The boosted Persona gets Power +4,000 this battle.",
      "Persona",
      "battle",
    ),
  ],
  2055: [draw],
  2056: [intercept],
  2057: [power],
  2059: [
    act(
      "Ally",
      "COST [put this Ally into Soul]. Give up to one of your units Power +3,000 until end of turn.",
      "own unit",
      "turn",
    ),
  ],
  2060: [intercept],
  2061: [power],
  2062: [
    auto(
      "Ally",
      "boost",
      "When this Ally boosts Chain-attack Sutherland, the boosted unit gets Power +4,000 this battle.",
      "supported unit",
      "battle",
    ),
  ],
  2064: [retire(0)],
  2065: [intercept],
  2066: [rush],
  2068: [draw],
  2069: [
    act(
      "Hand",
      "If your Persona is grade 2, reveal this card and pay COST [retire two of your Allies]. Ride this card from hand.",
    ),
  ],
  2070: [
    auto(
      "Field",
      "on placement",
      "When placed, retire one of your Allies.",
      "own Ally",
    ),
    auto(
      "Persona",
      "boosted",
      "When this unit is boosted, this unit gets Power +2,000 until end of turn.",
      "self",
      "turn",
    ),
  ],
  2071: [intercept],
  2072: [rise],
  2074: [refill],
  2075: [
    auto(
      "Ally",
      "on call",
      "When called, give one of your other units Power +2,000 until end of turn.",
      "own unit",
      "turn",
    ),
  ],
  2076: [
    auto(
      "Field",
      "on placement",
      "When placed, you may pay COST [Flip 2]. Choose an opposing Ally. It cannot Stand during your opponent’s next Stand phase.",
      "opposing Ally",
      "next Stand phase",
    ),
  ],
  2078: [
    auto(
      "Guardian",
      "enters Drop",
      "When this Guardian enters Drop, move it into Soul.",
    ),
  ],
  2080: [experiment("Rest this unit")],
};
