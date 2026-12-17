import { expect, it } from "vitest";
import { cards, info, serial, validate, teams, packs } from "./cards";
import {
  baseFilters,
  findCards,
  findInLibrary,
  libraryFilters,
} from "./workshop";
import { sample, tile } from "./visuals";
import { practice } from "./game";

const bt02 = { ...libraryFilters, set: "BT02" };

it("indexes only the 80 unique BT02 base prints with separate art and mobile frames", () => {
  const keys = findInLibrary(bt02);
  expect(keys).toEqual(Array.from({ length: 80 }, (_, i) => 2001 + i));

  expect(new Set(keys.map((k) => info(sample(k)).name)).size).toBe(80);
  for (const [i, k] of keys.entries()) {
    expect(serial(k)).toBe("BT02/" + String(i + 1).padStart(3, "0"));
    const card = info(sample(k));
    const html = tile(sample(k), "library");
    expect(html).toContain("card-" + k + ".webp");
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('class="unitFrame"');
    expect(html.includes("frameShield")).toBe(card.grade !== 3);
    expect(html.includes("frameTrigger")).toBe(!!card.trigger);
    expect(card.nation).not.toBe("Other");
    expect(card.playable).toBe(true);
    expect(cards[k]).toBe(card);
    expect(practice(k, 42).players[0].hand[0].key).toBe(k);
    expect(
      card.previousSkills
        .filter((a) => a.timing !== "TRIG")
        .map((a) => a.timing)
        .join(","),
      card.name,
    ).toBe(timing[i]);
    for (const a of card.skills) expect(a.id.startsWith(k + ".")).toBe(true);
  }
});

it("filters the library by set, title, nation and trigger", () => {
  expect(findInLibrary(libraryFilters)).toHaveLength(476);
  expect(findInLibrary({ ...libraryFilters, set: "BT01" })).toEqual(
    findCards(baseFilters).filter((k) => k <= 80),
  );
  expect(findInLibrary({ ...libraryFilters, search: "BT02/080" })).toEqual([
    2080,
  ]);
  expect(findInLibrary({ ...bt02, search: "King of Demonic Seas" })).toEqual([
    2011,
  ]);
  expect(findInLibrary({ ...bt02, nation: "Lyrical Monasterio" })).toEqual([
    2020, 2036, 2037, 2075,
  ]);
  expect(findInLibrary({ ...bt02, trigger: "Heal" })).toEqual([2047, 2054]);
  expect(libraryFilters).not.toHaveProperty("status");
});

it("admits BT02 cards in nation-compatible decks", () => {
  expect(findCards({ ...baseFilters, search: "BT02" })).toHaveLength(80);
  const team = teams[0];
  const deck = structuredClone(packs[team]);
  deck.ride[3] = 2004;
  expect(() => validate(team, deck)).not.toThrow();
});

// Base ability timings in print order, before the house trigger rule.
const timing = [
  "CONT,AUTO",
  "ACT",
  "AUTO",
  "AUTO,AUTO",
  "AUTO,ACT",
  "CONT",
  "CONT,AUTO",
  "AUTO,AUTO",
  "AUTO,AUTO",
  "CONT,AUTO",
  "AUTO,ACT",
  "AUTO",
  "CONT,ACT",
  "CONT,AUTO",
  "AUTO",
  "AUTO",
  "CONT",
  "AUTO",
  "CONT,AUTO",
  "AUTO",
  "AUTO,AUTO",
  "",
  "AUTO",
  "AUTO,ACT",
  "AUTO",
  "AUTO",
  "AUTO",
  "AUTO",
  "AUTO",
  "ACT",
  "ACT",
  "ACT",
  "AUTO",
  "AUTO",
  "AUTO,AUTO",
  "",
  "AUTO",
  "AUTO,AUTO",
  "ACT",
  "",
  "AUTO",
  "AUTO",
  "AUTO",
  "AUTO",
  "",
  "",
  "",
  "ACT",
  "AUTO",
  "ACT",
  "AUTO",
  "",
  "",
  "",
  "ACT",
  "AUTO",
  "ACT",
  "",
  "ACT",
  "AUTO",
  "ACT",
  "AUTO",
  "",
  "ACT",
  "AUTO",
  "AUTO",
  "",
  "ACT",
  "ACT",
  "AUTO,AUTO",
  "AUTO",
  "AUTO",
  "",
  "ACT",
  "AUTO",
  "AUTO",
  "",
  "AUTO",
  "",
  "ACT",
];
