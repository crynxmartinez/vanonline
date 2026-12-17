import { it, expect } from "vitest";
import { shareCode, listCode, importList, exportList } from "./lab-lists";
import { versionOf } from "./deck-version";
import { builtins } from "./workshop";
it("round trips prints and ride slots without carrying profile metadata", () => {
  for (const deck of builtins) {
    const d = { ...deck, notes: "secret", folder: "secret", name: "α 🎴" };
    expect(shareCode(d).length).toBeLessThan(listCode(d).length);
    for (const code of [shareCode(d), listCode(d), exportList(d)]) {
      const copy = importList(code, "draft");
      expect(versionOf(copy)).toBe(versionOf(d));
      expect(copy.name).toBe(d.name);
      expect(copy.notes).toBeUndefined();
      expect(copy.folder).toBeUndefined();
    }
  }
});
it("rejects invalid codes without making changes", () => {
  const d = builtins[0];
  for (const text of [
    shareCode(d) + "!",
    shareCode(d) + " ".repeat(16400),
    "VO2." + btoa("[1,2,3]"),
    "VO2." + btoa(JSON.stringify([d.name, d.nation, d.ride, d.units, d.g, {}])),
  ])
    expect(() => importList(text, "copy")).toThrow();
});
