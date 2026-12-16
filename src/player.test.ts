import { describe, expect, it } from "vitest";
import { playerStats, recordOnlineResult, validPlayerName } from "./player";
import { beginRun, fresh, loadData, saveData } from "./records";
import { builtins } from "./workshop";

function result(won: boolean, finished: number) {
  const run = beginRun(builtins[0], builtins[1], 1, 12);
  run.result = { won, reason: "Damage", damage: 4, turn: 8, finished };
  return run;
}

describe("Player record", () => {
  it("can open an older profile with no PvP results", () => {
    const data = loadData({ getItem: () => JSON.stringify(fresh()) });
    expect(playerStats(data, "All")).toMatchObject({
      played: 0, rate: null, best: 0, streak: 0, recent: [],
    });
  });

  it("keeps the correct replay index and excludes practice, imported and incomplete matches", () => {
    const data = fresh();
    data.history = [
      { ...result(true, 99), imported: true },
      { ...result(true, 90), test: true },
      { ...result(true, 50), campaign: 0 },
      { ...result(false, 42), result: undefined },
      result(false, 30), result(true, 20), result(true, 10),
    ];
    expect(playerStats(data, "All")).toMatchObject({
      played: 4, wins: 3, losses: 1, rate: 75, streak: 1, best: 2,
    });
    expect(playerStats(data, "VS AI")).toMatchObject({
      played: 3, rate: 67, streak: 0, best: 2,
    });
    expect(playerStats(data, "VS AI").recent[0].replay).toBe(4);
    expect(playerStats(data, "Campaign").recent.map(m => m.replay)).toEqual([2]);
  });

  it("records completed PvP once across reconnects and profile changes", () => {
    const data = fresh();
    data.history = [result(false, 20)];
    const state = { phase: "over", turn: 9, winner: 0 } as const;
    expect(recordOnlineResult(data,"a",{ ...state, phase:"main" },"Rin")).toBe(false);
    expect(recordOnlineResult(data,"a",{ ...state, winner:undefined },"Rin")).toBe(false);
    expect(recordOnlineResult(data,"a",state,"Rin",30)).toBe(true);
    let value = "";
    saveData(data, { setItem: (_, json) => { value = json; } });
    const saved = loadData({ getItem: () => value });
    saved.profile.name = "New";
    expect(recordOnlineResult(saved,"a",state,"Rin")).toBe(false);
    recordOnlineResult(saved,"b",{ ...state, winner:1 },"Alex",10);
    expect(playerStats(saved,"PvP")).toMatchObject({played:2,rate:50,streak:1});
    expect(playerStats(saved,"All").recent.map(m => m.finished)).toEqual([30,20,10]);
    expect(saved.onlineResults?.[0]).toEqual({
      id:"b", won:false, turn:9, opponent:"Alex", finished:10,
    });
  });

  it("limits the recent list without losing older wins", () => {
    const data = fresh();
    data.history = Array.from({ length: 7 }, (_, i) => result(true, i));
    const stats = playerStats(data, "All");
    expect(stats.recent.map(m => m.replay)).toEqual([6,5,4,3,2]);
    expect(stats.streak).toBe(7);
  });

  it("allows international names while enforcing online-safe display names", () => {
    expect(validPlayerName(" 結衣 🎲 ")).toBe(true);
    for (const name of ["  ", "x".repeat(25), "<b>", "A&B", "a\x00b"])
      expect(validPlayerName(name)).toBe(false);
  });
});
