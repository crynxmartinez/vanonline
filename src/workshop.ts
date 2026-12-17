import {
  info,
  matchesCard,
  teams,
  packs,
  isOrder,
  cards,
  setOf,
  serial,
  validate,
  type Team,
} from "./cards";

import { checkEntry, nation, nations, rules } from "./legacy";

export type Deck = (typeof packs)[Team] & {
  id: string;
  cover?: number;
  notes?: string;
  folder?: string;
  favorite?: boolean;
  name: string;
  // Compatibility with existing match setup and replay records. Legality uses nation.
  team: Team;
  g: number[];
};
export const builtins: Deck[] = [
  ...teams.map((team, i) => ({
    ...packs[team],
    id: "starter" + i,
    team,
    name: team,
    g: [],
  })),
];
export function gList(d: Deck) {
  return d.g.map((key) => {
    const card = cards[key];
    if (!card?.gUnit) throw Error("Unsupported G card");
    return card;
  });
}
export function checkDeck(d: Deck) {
  if (new Set(d.units.map(([k]) => k)).size !== d.units.length)
    throw Error("Merge duplicate stacks");
  validate(d.team, d, gList(d));
}
export function problem(d: Deck) {
  try {
    checkDeck(d);
    return "";
  } catch (err) {
    return err instanceof Error ? err.message : "Invalid deck";
  }
}
export function editCard(d: Deck, slot: string, key: number, delta: number) {
  if (delta > 0) {
    const card = cards[key];
    if (!card?.playable) throw Error("Unsupported card");
    checkEntry(d.nation, card, slot.startsWith("Ride") ? "Ride" : slot);
  }
  if (slot.startsWith("Ride"))
    d.ride[Number(slot.slice(4))] = delta > 0 ? key : 0;
  else if (slot === "G") {
    if (delta > 0) d.g.push(key);
    else if (d.g.includes(key)) d.g.splice(d.g.indexOf(key), 1);
  } else {
    const row = d.units.find((r) => r[0] === key);
    if (row) row[1] += delta;
    else if (delta > 0) d.units.push([key, delta]);
    d.units = d.units.filter((r) => r[1] > 0);
  }
}
export const baseFilters = {
  set: "All",
  era: "All",
  search: "",
  grade: "All",
  type: "All",
  trigger: "All",
  nation: "All",
  clan: "All",
  race: "All",
  sort: "ID",
};
export const allCards = Object.values(cards);
export const libraryCards = allCards;
export const libraryFilters = { ...baseFilters };
export const code = serial;
export { nation } from "./legacy";
export const deckNations = Object.keys(nations).filter((name) =>
  allCards.some((c) => c.playable && nation(c.clan) === name),
);
export function nationPoolNote(name: string) {
  const pool = allCards.filter(
    (c) => c.playable && !c.gUnit && nation(c.clan) === name,
  );
  const maxTriggers =
    new Set(pool.filter((c) => c.trigger).map((c) => c.name)).size *
    rules.limit;
  if (maxTriggers < rules.triggers)
    return (
      "Draft only · " +
      maxTriggers +
      "/" +
      rules.triggers +
      " triggers available"
    );
  if (
    new Set(pool.map((c) => c.name)).size * rules.limit <
    rules.main + rules.rides
  )
    return "Draft only · too few cards in this set";
  return "";
}
export function pickerFilters(d: Deck, slot: string) {
  return {
    ...baseFilters,
    nation: d.nation,
    type: slot === "G" ? "G unit" : "All",
    grade: slot.startsWith("Ride") ? slot.slice(4) : "All",
  };
}
export const typeOf = (k: number) =>
  info({ key: k }).gUnit
    ? "G unit"
    : isOrder({ key: k, id: "" })
      ? "Order"
      : info({ key: k }).trigger
        ? "Trigger"
        : "Unit";
export function findInLibrary(f: typeof libraryFilters) {
  return findCards(f, libraryCards);
}
export function findCards(f: typeof baseFilters, pool = allCards) {
  const match = (x: string, y: string) => x === "All" || x === y;
  return pool
    .filter(
      (c) =>
        match(f.set, setOf(c.key)) &&
        match(f.era, c.era) &&
        matchesCard(c, f.search) &&
        match(f.grade, String(c.grade)) &&
        match(f.nation, nation(c.clan)) &&
        match(f.clan, c.clan) &&
        match(f.race, c.race) &&
        match(f.type, typeOf(c.key)) &&
        match(f.trigger, c.trigger || "None"),
    )
    .sort((a, b) =>
      f.sort === "Name"
        ? a.name.localeCompare(b.name)
        : f.sort === "Grade"
          ? a.grade - b.grade
          : a.key - b.key,
    )
    .map((c) => c.key);
}
