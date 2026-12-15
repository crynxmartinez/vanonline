// Legacy Prem v1.5 is the sole ruleset. Era is catalog metadata only.
export const rules = Object.freeze({
  version: "Legacy Prem 1.5",
  eras: ["Original", "G", "V", "D"] as const,
  base3: 11,
  trigger: 5,
  main: 50,
  rides: 4,
  limit: 4,
  triggers: 16,
  heals: 4,
  sentinels: 4,
  gMax: 16,
  gb8Max: 1,
});
export type CardEra = (typeof rules.eras)[number];
export function legacyStats(card: {
  era: CardEra;
  grade: number;
  power: number;
  guard: number;
}) {
  return {
    era: card.era,
    power: card.grade === 3 ? rules.base3 : card.power,
    guard: card.guard,
  };
}

// Narrow snapshot for this project's supplied base IDs, not a general tournament validator.
export const restrictions = {
  baselineFormat: "English Premium · Clan Fight",
  source: "https://en.cf-vanguard.com/howto/fighters_rules/deckrules/",
  updated: "2026-12-01",
  checked: "2026-12-13",
  localEffective: "2026-12-13",
  scope: "BT01/001–080 base ID and name comparisons only",
  provisional: true,
};
// Requirements shared by the starters and the training positions.
export const nations: Record<string, string[]> = {
  "Keter Sanctuary": [
    "Royal Paladin",
    "Oracle Think Tank",
    "Shadow Paladin",
    "Gold Paladin",
    "Genesis",
    "Angel Feather",
  ],
  "Dragon Empire": ["Kagero", "Tachikaze", "Nubatama", "Narukami", "Murakumo"],
  "Brandt Gate": ["Nova Grappler", "Dimension Police", "Link Joker"],
  "Dark States": [
    "Dark Irregulars",
    "Spike Brothers",
    "Pale Moon",
    "Gear Chronicle",
  ],
  Stoicheia: [
    "Granblue",
    "Megacolony",
    "Neo Nectar",
    "Aqua Force",
    "Great Nature",
  ],
  "Lyrical Monasterio": ["Bermuda Triangle"],
};
export const nation = (clan: string) =>
  Object.hasOwn(nations, clan)
    ? clan
    : (Object.keys(nations).find((n) => nations[n].includes(clan)) ?? "Other");

export interface Eligibility {
  key?: number;
  name: string;
  clan: string;
  gUnit?: boolean;
  gb?: number;
  over?: boolean;
  energy?: boolean;
  giftAbility?: boolean;
  giftIcon?: boolean;
}
export function checkEntry(nation: string, card: Eligibility, zone: string) {
  const fail = (reason: string) => {
    throw Error(zone + " · " + card.name + " · " + reason);
  };
  if (
    !Object.hasOwn(nations, nation) ||
    (!nations[nation].includes(card.clan) && card.clan !== nation)
  )
    fail("Wrong nation");
  if (card.energy || card.giftAbility || card.over)
    fail("Excluded in Legacy Prem");
  if (!!card.gUnit !== (zone === "G")) fail("Invalid zone");
}
export function validateG(nation: string, entries: Eligibility[]) {
  if (entries.length > rules.gMax) throw Error("G deck exceeds 16");
  for (const c of entries) {
    checkEntry(nation, c, "G");
    if (entries.filter((g) => g.name === c.name).length > rules.limit)
      throw Error("G · Too many copies of " + c.name);
  }
  if (entries.filter((c) => c.gb === 8).length > rules.gb8Max)
    throw Error("Only one GB8 card");
}

export function canStride(own: number, enemy: number, openingGrade: number) {
  return (own >= 3 && enemy >= 3) || openingGrade >= 3;
}
export function canGGuard(own: number, enemy: number, used: number) {
  return own >= 3 && enemy >= 3 && used < 4;
}
export function stridePayments(grades: number[]) {
  const results: number[][] = [];
  function visit(start: number, total: number, indices: number[]) {
    if (total >= 3) {
      results.push(indices);
      return;
    }
    for (let i = start; i < grades.length; i++)
      if (grades[i] > 0) visit(i + 1, total + grades[i], [...indices, i]);
  }
  visit(0, 0, []);
  return results.filter((indices) =>
    indices.every(
      (i) => indices.reduce((sum, j) => sum + (j === i ? 0 : grades[j]), 0) < 3,
    ),
  );
}
