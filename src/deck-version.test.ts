import { it, expect } from "vitest";
import { versionOf } from "./deck-version";
import { builtins } from "./workshop";
it("keeps exact prints, counts, G, ride order and rule generation independent of cosmetics", () => {
  const deck = builtins[0],
    key = versionOf(deck),
    d = structuredClone(deck);
  expect(versionOf(d, {})).not.toBe(versionOf(d, { timing: 2 }));
  d.name = "new";
  d.cover = 99;
  d.units.reverse();
  expect(versionOf(d)).toBe(key);
  for (const edit of [
    (x: typeof d) => x.units[0][0]++,
    (x: typeof d) => x.units[0][1]++,
    (x: typeof d) => x.g.push(5),
    (x: typeof d) => x.ride.reverse(),
  ]) {
    const copy = structuredClone(d);
    edit(copy);
    expect(versionOf(copy)).not.toBe(key);
  }
});
