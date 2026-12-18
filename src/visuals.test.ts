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
  it("prints name, current Power and Critical inside the field frame", () => {
    const flow = sample(4031);
    const field = tile(flow, "field", { power: 10, critical: 2 });
    expect(field).toContain('class="frameShield">10K');
    expect(field).toMatch(/class="frameName"[^>]*>Enigman Flow</);
    expect(field).toContain('class="framePower raisedPower">10,000<');
    expect(field).toContain('class="frameCrit">2<');
    expect(tile(flow, "field", { power: 3, critical: 1 })).toContain('lowerPower">3,000<');
    expect(tile(flow)).toContain('class="framePower">5,000<');
  });
  it("retains the name and shield without attack stats when guarding", () => {
    const guard = tile(sample(2), "guard");
    expect(guard).toContain("frameShield");
    expect(guard).toContain("frameName");
    expect(guard).not.toMatch(/framePower|frameCrit|9,000/);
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
      expect(tile(sample(card.key), "field")).toBe(markup);
      for (const skill of card.skills) expect(markup).not.toContain(skill.text);
    }
  });
});
