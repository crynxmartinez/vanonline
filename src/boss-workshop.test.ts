import { it, expect } from "vitest";
import { startBoss, fillPackage, partners } from "./boss-workshop";
import { problem } from "./workshop";
import { bossKeys } from "./eligibility";
it("starts all 55 approved bosses with legal package previews and no mutation", () => {
  expect(bossKeys.size).toBe(55);
  for (const key of bossKeys) {
    const d = startBoss(key, "new");
    const { next } = fillPackage(d);
    expect(d.units).toEqual([]);
    expect(next.ride[3]).toBe(key);
    expect(problem(next), String(key)).toBe("");
  }
  expect(() => startBoss(5008, "support")).toThrow();
  const list = partners(startBoss(4006, "e"));
  expect(list.some((c) => c.key === 4018)).toBe(true);
  expect(list.some((c) => c.group === "Retirement")).toBe(true);
}, 30000);
