import type { State } from "./game";
import { opponents, type Data } from "./records";

export const recordModes = ["All", "PvP", "VS AI", "Campaign"] as const;
export type RecordMode = (typeof recordModes)[number];
type MatchSummary = {
  mode: Exclude<RecordMode, "All">;
  opponent: string;
  won: boolean;
  turn: number;
  finished: number;
  replay?: number;
  deck?: string;
};

export function validPlayerName(value: string) {
  const name = value.trim();
  return name.length > 0 && name.length <= 24 && !/[<>&\x00-\x1f]/.test(name);
}

// Online snapshots are already projected with the local player in seat zero.
export function recordOnlineResult(
  data: Data,
  id: string,
  state: Pick<State, "phase" | "turn" | "winner">,
  opponent: string,
  finished = Date.now(),
) {
  if (!id || state.phase !== "over" || state.winner === undefined) return false;
  const results = (data.onlineResults ??= []);
  if (results.some((r) => r.id === id)) return false;
  results.unshift({ id, opponent, won: state.winner === 0, turn: state.turn, finished });
  return true;
}

export function playerStats(data: Data, mode: RecordMode) {
  const matches: MatchSummary[] = [];
  if (mode === "All" || mode === "PvP") {
    for (const result of data.onlineResults ?? [])
      matches.push({ ...result, mode: "PvP" });
  }
  data.history.forEach((run, replay) => {
    if (!run.result || run.test || run.imported) return;
    const kind = run.campaign === undefined ? "VS AI" : "Campaign";
    if (mode !== "All" && mode !== kind) return;
    matches.push({
      ...run.result,
      mode: kind,
      opponent: opponents[run.level]?.name ?? "AI",
      deck: run.setup.lists[0].name,
      replay,
    });
  });
  matches.sort((a, b) => b.finished - a.finished);
  let wins = 0, streak = 0, best = 0;
  for (let i = matches.length - 1; i >= 0; i--) {
    if (matches[i].won) {
      wins++;
      best = Math.max(best, ++streak);
    } else streak = 0;
  }
  const played = matches.length;
  return {
    played, wins, losses: played - wins, streak, best,
    rate: played ? Math.round(100 * wins / played) : null,
    recent: matches.slice(0, 5),
  };
}
