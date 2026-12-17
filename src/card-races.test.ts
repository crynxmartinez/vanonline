import { describe, expect, it } from "vitest";
import { cards, matchesCard } from "./cards";
import { chimera } from "./approved-passive-power";
import { baseFilters, findCards, findInLibrary } from "./workshop";

describe("printed races", () => {
  it("classifies every print, including reprints", () => {
    const prints = Object.values(cards);
    expect(prints).toHaveLength(476);
    expect(new Set(prints.map(c => c.race)).size).toBe(36);
    const seen = new Map<string, string>();
    for (const c of prints) {
      expect(c.race).toBeTruthy();
      expect(seen.get(c.name) ?? c.race).toBe(c.race);
      seen.set(c.name, c.race);
    }
  });

  it("searches race, clan, nation and the full displayed line", () => {
    for (const query of ["human", "ROYAL PALADIN", "Keter Sanctuary",
      "Human/Royal Paladin/Keter Sanctuary", "Human / Royal Paladin / Keter Sanctuary"]) {
      expect(matchesCard(cards[9], query)).toBe(true);
    }
    expect(findInLibrary({ ...baseFilters, search: "Vampire" })).toContain(3001);
    expect(matchesCard(cards[9], "BT01/009")).toBe(true);
  });

  it("separates name and skill mentions from exact race requirements", () => {
    expect(matchesCard(cards[9], "Demon")).toBe(true);
    const demons = findInLibrary({ ...baseFilters, race: "Demon" });
    expect(demons).not.toContain(9);
    expect(demons).toContain(3002);
    expect(findCards({ ...baseFilters, race: "Chimera", search: "Manticore",
      clan: "Pale Moon", nation: "Dark States" })).toContain(3027);
    expect(matchesCard(cards[6004], "Chimera")).toBe(true);
    const eligible = [3027, 3028, 3044, 5008, 6013];
    expect(findCards({ ...baseFilters, race: "Chimera" })).toEqual(eligible);
    expect(Object.values(cards).filter(c => chimera({ key: c.key, id: "test" }))
      .map(c => c.key)).toEqual(eligible);
  });

  it("keeps the Dinosaur skill group separate from printed races", () => {
    const group = Object.values(cards).filter(c => c.dinosaur);
    expect(group.map(c => c.key)).toEqual([
      33, 34, 66, 67, 2034, 2035, 2069, 2070, 3004, 3017, 3033, 3034, 3059, 3060, 3061,
    ]);
    expect(group.every(c => matchesCard(c, "Dinosaur"))).toBe(true);
    expect(findCards({ ...baseFilters, race: "High Beast", search: "Dinosaur" })).toContain(3017);
    expect(findCards({ ...baseFilters, race: "Dinodragon" })).not.toContain(3017);
  });
});
