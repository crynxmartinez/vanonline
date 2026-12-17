import { expect, it } from "vitest";
import { cards } from "./cards";
import { apply, legal, ready } from "./game";
import { GuardDraft } from "./match";
import { availability, forecast, resourceBranches, resourceCost } from "./inspection";
import { suggestGuards } from "./guard-help";
import { duel, guard, play, strike } from "./test-support/battle-scene";

it("previews both Phantom Blaster payments without changing the pending decision", () => {
  const s = duel();
  s.phase = "main";
  s.active = 0;
  const p = s.players[0];
  p.approvedSet = p.roundTwo = p.personaSet = p.supportSet = p.chainSet = true;
  const boss = ready({ key: 4001, id: "boss" });
  p.field[1] = boss;
  p.hand = [{ key: 4001, id: "second" }];
  p.damage = [0, 1].map(i => ({ id: "damage" + i, key: 2, up: true }));
  for (const slot of [0, 2, 3]) p.field[slot] = ready({ key: 42, id: "ally" + slot });
  const skill = cards[4001].skills.find(a => a.timing === "ACT")!;
  const before = structuredClone(s);
  expect(availability(s, boss, skill)).toBe("Available now");
  const branches = resourceBranches(s, boss, skill);
  expect(branches.map(b => b.changes)).toEqual([
    "face-up damage 2 → 0 · Allies 3 → 0",
    "hand 1 → 0 · Allies 3 → 0",
  ]);
  expect(s).toEqual(before);
  const next = apply(s, legal(s).find(m => m.kind === "skill" && m.slot === 1)!);
  expect(legal(next).filter(m => m.kind === "pick")).toHaveLength(2);
  p.hand = [];
  expect(resourceBranches(s, boss, skill)[1].missing.join(" ")).toContain("Phantom Blaster Dragon");
  expect(availability(s, boss, skill)).toBe("Available now");
  p.field[3] = null;
  expect(availability(s, boss, skill)).toMatch(/Insufficient cost.*3 Allies/);
  expect(resourceCost(s, "Counter Flip 2").changes).toBe("");
  expect(resourceCost(s, "Flip 1 & Vent 2").missing.join(" ")).toContain("2 Soul");
});

it("shows a 5K gap, a tie, a reversible guard and a Perfect Guard override", () => {
  const base = play(duel(), strike());
  const draft = new GuardDraft(base);
  const defended = draft.add(guard);
  expect(forecast(defended)).toContain("5,000 short");
  expect(forecast(draft.remove(0))).not.toContain("short");
  const tied = structuredClone(defended);
  tied.players[1].field[0]!.bonus += 5;
  expect(forecast(tied)).toContain("Tie · hits");
  tied.attack!.blocked = true;
  expect(forecast(tied)).toContain("Perfect guard");
  expect(forecast(tied)).not.toContain("sixth");
  base.players[0].damage = Array.from({ length: 5 }, (_, i) => ({ id: String(i), key: 2, up: true }));
  expect(forecast(base)).toContain("Possible sixth damage");
});

it("can keep a Heal while replacing the editable guard draft with a legal alternative", () => {
  const s = duel();
  const heal = Object.values(cards).find(c => c.trigger === "Heal")!;
  s.players[0].hand = [{ key: heal.key, id: "heal" }, { key: 12, id: "other" }];
  const base = play(s, strike());
  const before = structuredClone(base);
  const plans = suggestGuards(base);
  const alternative = plans.find(p => p.label.includes("Preserve Heals"))!;
  expect(alternative.defense).toBe(23);
  const after = new GuardDraft(base).replace(alternative.moves);
  expect(after.players[0].hand.some(c => c.id === "heal")).toBe(true);
  expect(base).toEqual(before);
});
