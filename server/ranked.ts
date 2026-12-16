import { createHash, randomUUID } from "node:crypto";
import { other } from "../src/game";
import { rankedRules, type Account } from "../src/ranked-types";
import type { Table } from "./rules";
import type { Database } from "./store";

type Conn = Awaited<ReturnType<Database["connect"]>>;
export const privatePolicy = {
  results: true,
  ranked: true,
  rewards: true,
  rules: rankedRules,
  starting: 1000,
  placements: 10,
  k: 32,
  weeks: 8,
  band: 100,
  increase: 50,
  interval: 20000,
  maximum: 400,
  dailyXp: 25,
  achievementXp: 25,
};
export type Policy = typeof privatePolicy;
// The private policy is injected only by the isolated server and tests.
export const releasePolicy: Policy = {
  ...privatePolicy,
  ranked: false,
  rewards: false,
  results: process.env.VANONLINE_RESULTS === "1",
};
export function band(ms: number, p: Policy) {
  return Math.min(
    p.maximum,
    p.band + p.increase * Math.max(0, Math.floor(ms / p.interval)),
  );
}
export function ratingDelta(a: number, b: number, won: boolean, p: Policy) {
  return Math.round(p.k * (Number(won) - 1 / (1 + 10 ** ((b - a) / 400))));
}
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export function schedule(now: number, p: Policy) {
  const interval = p.weeks * 7 * 86400000;
  const from = Math.floor(now / interval) * interval;
  return { season: day(from), ends: from + interval };
}
export async function identity(c: Conn, guest: string) {
  const { rows } = await c.query(
    "SELECT account FROM vo_sessions WHERE guest_hash=$1",
    [guest],
  );
  return String(rows[0]?.account ?? guest);
}
export async function bind(
  c: Conn,
  guest: string,
  op: "register" | "recover",
  code: string,
) {
  // Same reservation lock as matchmaking. Never orphan a live game or replace a device's account.
  await c.query("SELECT pg_advisory_xact_lock(746381)");
  if (
    (await c.query("SELECT 1 FROM vo_players WHERE player=$1", [guest]))
      .rowCount
  )
    return false;
  const hash = createHash("sha256")
    .update("vanonline/recover/" + code)
    .digest("hex");
  const prior = await identity(c, guest);
  const existing = (
    await c.query("SELECT account FROM vo_accounts WHERE recovery_hash=$1", [
      hash,
    ])
  ).rows[0];
  if (prior !== guest) return existing?.account === prior;
  if (op === "register" ? !!existing : !existing) return false;
  const id = existing?.account ?? "account:" + randomUUID();
  if (!existing)
    await c.query(
      "INSERT INTO vo_accounts(account,recovery_hash,alias) VALUES ($1,$2,$3)",
      [id, hash, "Pilot " + randomUUID().slice(0, 8)],
    );
  await c.query("INSERT INTO vo_sessions(guest_hash,account) VALUES ($1,$2)", [
    guest,
    id,
  ]);
  return true;
}
// Ratings carry over. Only placements and leaderboard membership are season-specific.
async function score(c: Conn, id: string, season: string, p: Policy) {
  const row = (
    await c.query(
      "SELECT rating,played,season FROM vo_ratings WHERE account=$1 AND season<=$2 ORDER BY season DESC LIMIT 1",
      [id, season],
    )
  ).rows[0];
  return {
    rating: Number(row?.rating ?? p.starting),
    played: Number(row?.season === season ? row.played : 0),
  };
}
export async function queueInfo(c: Conn, id: string, now: number, p: Policy) {
  const { season } = schedule(now, p);
  const { rating } = await score(c, id, season, p);
  return { rating, season, rules: p.rules };
}
export async function account(
  c: Conn,
  id: string,
  now: number,
  p: Policy,
): Promise<Account> {
  const { season, ends } = schedule(now, p);
  const { rating, played } = await score(c, id, season, p);
  const alias = (
    await c.query("SELECT alias FROM vo_accounts WHERE account=$1", [id])
  ).rows[0]?.alias;
  const summary = (
    await c.query(
      `SELECT count(*) FILTER (WHERE winner=$1)::int wins,
    count(*) FILTER (WHERE loser=$1)::int losses FROM vo_results WHERE winner=$1 OR loser=$1`,
      [id],
    )
  ).rows[0];
  const daily = (
    await c.query(
      "SELECT matches, calls, blocks FROM vo_daily WHERE account=$1 AND day=$2",
      [id, day(now)],
    )
  ).rows[0];
  const grants = (
    await c.query(
      `SELECT coalesce(sum(xp),0)::int xp, array_agg(goal) FILTER (WHERE period='permanent') achievements FROM vo_grants WHERE account=$1`,
      [id],
    )
  ).rows[0];
  const leaders = (
    await c.query(
      `SELECT alias,rating,played FROM vo_ratings JOIN vo_accounts USING(account)
    WHERE season=$1 ORDER BY rating DESC, alias LIMIT 20`,
      [season],
    )
  ).rows as Account["leaders"];
  const recent = (
    await c.query(
      `SELECT before_rating,delta,after_rating,reason,r.season FROM vo_changes r
    JOIN vo_results USING(game) WHERE account=$1 ORDER BY finished_at DESC LIMIT 5`,
      [id],
    )
  ).rows as Account["recent"];
  const seed = createHash("sha256")
    .update("missions/" + id + "/" + day(now))
    .digest();
  const order = [0, 1, 2].sort((a, b) => seed[a] - seed[b]);
  return {
    status: "account",
    now,
    registered: !!alias,
    alias: alias ?? "",
    ranked: p.ranked,
    rewards: p.rewards,
    season,
    ends,
    rating,
    placements: Math.min(played, p.placements),
    required: p.placements,
    wins: summary.wins,
    losses: summary.losses,
    xp: grants.xp,
    achievements: grants.achievements ?? [],
    daily: { day: day(now), matches: 0, calls: 0, blocks: 0, order, ...daily },
    leaders,
    recent,
  };
}

async function pay(
  c: Conn,
  game: string,
  id: string,
  t: Table,
  now: number,
  p: Policy,
) {
  if (!id.startsWith("account:") || !t.progress) return;
  const stats = t.progress[t.users.indexOf(id)];
  const period = day(now);
  const current = (
    await c.query(
      `INSERT INTO vo_daily(account,day,matches,calls,blocks) VALUES($1,$2,1,$3,$4)
    ON CONFLICT(account,day) DO UPDATE SET matches=vo_daily.matches+1,
    calls=vo_daily.calls+EXCLUDED.calls,blocks=vo_daily.blocks+EXCLUDED.blocks RETURNING calls,blocks`,
      [id, period, stats.calls, stats.blocks],
    )
  ).rows[0];
  const goals = ["finish"];
  if (current.calls >= 3) goals.push("calls");
  if (current.blocks >= 1) goals.push("block");
  const awards = goals.map((goal) => [period, goal, p.dailyXp]);
  if (stats.miracle) awards.push(["permanent", "miracle", p.achievementXp]);
  const nations = (
    await c.query(
      `SELECT count(DISTINCT winning_nation)::int n FROM vo_results
    WHERE winner=$1 AND evidence->>'eligible'='true'`,
      [id],
    )
  ).rows[0].n;
  if (nations >= 2) awards.push(["permanent", "nations", p.achievementXp]);
  for (const [when, goal, xp] of awards)
    await c.query(
      `INSERT INTO vo_grants(account,period,goal,game,xp)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
      [id, when, goal, game, xp],
    );
}

// Called while the game row is locked. Roll back the game, both ratings and every grant together.
export async function settle(
  c: Conn,
  game: string,
  t: Table,
  now: number,
  p: Policy,
) {
  const state = t.state;
  if (
    !state ||
    state.phase !== "over" ||
    state.winner === undefined ||
    !state.reason
  )
    return;
  const eligible =
    state.turn >= 4 ||
    state.reason === "Six damage." ||
    state.reason === "Deck empty.";
  const evidence = {
    eligible,
    turn: state.turn,
    damage: state.players.map((u) => u.damage.length),
    progress: t.progress,
    deckHashes: t.entries.map((e) =>
      createHash("sha256").update(JSON.stringify(e.deck)).digest("hex"),
    ),
  };
  const saved = await c.query(
    `INSERT INTO vo_results(game,mode,rules,season,winner,loser,reason,winning_nation,
    revision,finished_at,evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT DO NOTHING RETURNING game`,
    [
      game,
      t.season ? "ranked" : "casual",
      t.rules ?? "legacy-prem-1.5",
      t.season ?? null,
      t.users[state.winner],
      t.users[other(state.winner)],
      state.reason,
      t.entries[state.winner].deck.nation,
      t.revision,
      new Date(now),
      JSON.stringify(evidence),
    ],
  );
  if (!saved.rowCount) return;
  if (t.season) {
    const first = await score(c, t.users[0], t.season, p),
      second = await score(c, t.users[1], t.season, p);
    const delta = ratingDelta(
      first.rating,
      second.rating,
      state.winner === 0,
      p,
    );
    for (const seat of [0, 1] as const) {
      const { rating, played } = seat === 0 ? first : second;
      const change = seat === 0 ? delta : -delta;
      await c.query(
        `INSERT INTO vo_ratings(account,season,rating,played) VALUES($1,$2,$3,$4)
        ON CONFLICT(account,season) DO UPDATE SET rating=EXCLUDED.rating, played=EXCLUDED.played`,
        [t.users[seat], t.season, rating + change, played + 1],
      );
      await c.query(
        `INSERT INTO vo_changes(game,account,season,before_rating,delta,after_rating)
        VALUES($1,$2,$3,$4,$5,$6)`,
        [game, t.users[seat], t.season, rating, change, rating + change],
      );
    }
  }
  if (p.rewards && eligible)
    for (const id of t.users) await pay(c, game, id, t, now, p);
}

// Operator-only maintenance for a confirmed server failure. No client action calls this.
export async function voidServerFault(database: Database, game: string) {
  const c = await database.connect();
  try {
    await c.query("BEGIN");
    const record = (
      await c.query("SELECT data FROM vo_games WHERE id=$1 FOR UPDATE", [game])
    ).rows[0];
    if (!record || JSON.parse(record.data).state?.phase === "over")
      throw Error("Cannot void a missing or completed game");
    await c.query(
      "INSERT INTO vo_voided(game,reason) VALUES($1,'server-fault')",
      [game],
    );
    await c.query("DELETE FROM vo_players WHERE game=$1", [game]);
    await c.query("DELETE FROM vo_games WHERE id=$1", [game]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
