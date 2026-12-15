import { describe, expect, it } from "vitest";
import { cards } from "./cards";
import { face, frameForClan, sample, tile, triggerIcon } from "./visuals";

describe("compact unit faces", () => {
  it.each([
    ["Royal Paladin", "Keter Sanctuary"],
    ["Kagero", "Dragon Empire"],
    ["Nova Grappler", "Brandt Gate"],
    ["Dark Irregulars", "Dark States"],
    ["Granblue", "Stoicheia"],
    ["Bermuda Triangle", "Lyrical Monasterio"],
  ])("uses the Field asset for %s and its nation", (clan, nation) => {
    expect(decodeURI(frameForClan(clan, 0, "Critical"))).toContain(
      "/Field/Trigger/" + nation + ".webp",
    );
    const url = frameForClan(clan, 2);
    expect(decodeURI(url)).toContain("/Field/" + nation + ".webp");
    expect(frameForClan(nation, 2)).toBe(url);
    expect(decodeURI(frameForClan(clan, 3))).toContain(
      "/Field/Grade3/" + nation + ".webp",
    );
  });
  it("gives each trigger a distinct icon, including Front", () => {
    const types = ["Critical", "Draw", "Stand", "Heal", "Front"] as const;
    const urls = types.map(
      (type) => triggerIcon(type).match(/src="([^"]+)"/)?.[1],
    );
    expect(urls.every(Boolean)).toBe(true);
    expect(new Set(urls).size).toBe(types.length);
  });
  it("leaves power to the live readout on the field and shows only shield when guarding", () => {
    const card = sample(2);
    for (const mode of ["field", "guard"] as const) {
      const markup = tile(card, mode);
      expect(markup).toContain("frameShield");
      expect(markup).not.toContain("framePower");
      expect(markup).not.toContain("9,000");
    }
  });
  it("uses a single framed face throughout the catalog and keeps rules off it", () => {
    for (const card of Object.values(cards)) {
      const markup = tile(sample(card.key));
      expect(markup).toContain('class="unitFrame"');
      expect(markup.includes("frameShield")).toBe(card.grade !== 3);
      expect(markup.includes("/Grade3/")).toBe(card.grade === 3);
      expect(markup).toContain('class="frameGrade">' + card.grade);
      expect(markup.includes('class="frameTrigger"')).toBe(
        Boolean(card.trigger),
      );
      expect(markup.includes("/Trigger/")).toBe(Boolean(card.trigger));
      if (card.trigger) {
        for (const view of ["field", "guard", "full"] as const) {
          expect(tile(sample(card.key), view)).toContain(
            triggerIcon(card.trigger),
          );
        }
      }
      expect(face(card.key)).toContain(markup);
      for (const skill of card.skills) expect(markup).not.toContain(skill.text);
    }
  });
});
