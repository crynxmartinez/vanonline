import { it, expect } from "vitest";
import { eligibleBranches, relations } from "./relationships";
import { cards } from "./cards";
it("connects both directions while distinguishing search branches", () => {
  expect(eligibleBranches(2029).map((b) => b.units.length)).toEqual([24, 1, 2]);
  expect(relations(3036).some((r) => r.key === 2029)).toBe(true);
  expect(eligibleBranches(1)[1].units.map((c) => c.key)).toEqual([2]);
  expect(
    eligibleBranches(1)[0].units.every(
      (c) => c.grade < 3 && c.nation === cards[1].nation,
    ),
  ).toBe(true);
  expect(Object.values(cards).filter((c) => c.race === "Chimera")).toHaveLength(
    5,
  );
  expect(eligibleBranches(3052)[0].units.map((c) => c.key)).toEqual([
    3027, 3028, 3044, 5008,
  ]);
  for (const c of Object.values(cards))
    for (const r of relations(c.key))
      expect(cards[r.key].nation).toBe(c.nation);
});
