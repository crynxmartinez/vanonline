export const rankedRules = "legacy-prem-1.5/r2";
export type Account = {
  status: "account";
  registered: boolean;
  alias: string;
  ranked: boolean;
  rewards: boolean;
  season: string;
  ends: number;
  now: number;
  rating: number;
  placements: number;
  required: number;
  wins: number;
  losses: number;
  xp: number;
  daily: {
    day: string;
    matches: number;
    calls: number;
    blocks: number;
    order?: number[];
  };
  achievements: string[];
  leaders: { alias: string; rating: number; played: number }[];
  recent: {
    before_rating: number;
    delta: number;
    after_rating: number;
    reason: string;
    season: string;
  }[];
};
