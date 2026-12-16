import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { choose, decision } from "./ai";
import {
  applyRewards,
  collection,
  deckReward,
  campaignPage,
  campaignStage,
  campaignTitle,
  chooseReward,
  recordCampaignWin,
  saveStars,
  stars,
} from "./campaign";
import { apply, start } from "./game";
import { roster } from "./roster";
import { builtins, checkDeck } from "./workshop";

beforeEach(() => {
  const saves = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saves.get(key) ?? null,
    setItem: (key: string, value: string) => saves.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("deck preferences inherit, reject locked previews and can revert without losing unlocks",()=>{
  deckReward("blue",3);
  expect(collection("blue").equipped).toEqual([]);
  recordCampaignWin(0);
  chooseReward(0);
  expect(collection("blue").equipped).toContain(0);
  deckReward("blue",0);
  expect(collection("blue").equipped).not.toContain(0);
  expect(collection("red").equipped).toContain(0);
  deckReward("blue");
  expect(collection("blue").equipped).toContain(0);
  expect(collection().cleared).toBe(1);
});

it("unlocks in order and lets cleared fights be replayed without skipping ahead", () => {
  recordCampaignWin(8);
  expect(campaignStage(1)).toBeUndefined();
  const nations = new Set<string>();
  for (let i = 0; i < 10; i++) {
    const stage = campaignStage(i)!;
    const deck =
      stage.deck ?? roster.find((r) => r.anchor === stage.anchor)!.deck;
    checkDeck(deck);
    if (i >= 1 && i <= 6) {
      expect(deck.nation).toBe(stage.chapter);
      nations.add(deck.nation);
    }
    expect(campaignStage(i + 1)).toBeUndefined();
    recordCampaignWin(i);
    recordCampaignWin(i);
    expect(campaignStage(i)).toEqual(stage);
  }
  expect(nations.size).toBe(6);
  expect(campaignPage("A < B")).toContain("A &lt; B");
  expect(campaignPage("starter")).toContain("Tournament won");
});

it.each([3, 4])(
  "finishes campaign deck %i in both starting positions",
  (index) => {
    for (let i = 0; i < index; i++) recordCampaignWin(i);
    const deck = campaignStage(index)!.deck!;
    for (const first of [0, 1] as const) {
      let s = start("Royal Paladin", 651 + index, first, [builtins[0], deck]);
      for (let step = 0; step < 1000 && s.phase !== "over"; step++)
        s = apply(s, choose(decision(s)));
      expect(s.phase).toBe("over");
    }
  },
);

it("equips only earned rewards, swaps titles, and retains best challenge scores on reload", async () => {
  const toggle = vi.fn();
  vi.stubGlobal("document", { documentElement: { classList: { toggle } } });
  chooseReward(4);
  expect(campaignTitle()).toBeUndefined();
  for (let i = 0; i < 10; i++) recordCampaignWin(i);
  for (let i = 0; i < 5; i++) chooseReward(i);
  applyRewards();
  expect(toggle).toHaveBeenCalledWith("reward-fox", true);
  expect(toggle).toHaveBeenCalledWith("reward-aurora", true);
  expect(toggle).toHaveBeenCalledWith("reward-sunburst", true);
  expect(campaignTitle()).toBe("Grand Champion");
  chooseReward(4);
  expect(campaignTitle()).toBeUndefined();
  chooseReward(1);
  saveStars(4, 2);
  saveStars(4, 1);
  saveStars(2, 1);
  saveStars(2, 3);
  expect(stars(4)).toBe(2);
  vi.stubGlobal("document", undefined);
  vi.resetModules();
  const restored = await import("./campaign");
  expect(restored.campaignTitle()).toBe("Circuit Ace");
  expect(restored.stars(2)).toBe(1);
  expect(restored.stars(4)).toBe(2);
  expect(restored.campaignPage("starter")).toContain("Tournament won");
});

it("keeps incompatible data intact and reports temporary play", async () => {
  vi.resetModules();
  const campaign = await import("./campaign");
  const key = "vanonline.campaign.1";
  localStorage.setItem(key, "incompatible");
  campaign.recordCampaignWin(0);
  expect(campaign.campaignPage("starter")).toContain("Save unavailable");
  expect(campaign.campaignStage(1)).toBeDefined();
  expect(localStorage.getItem(key)).toBe("incompatible");
});
