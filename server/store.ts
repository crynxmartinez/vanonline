import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { reportCategories, reportLimit } from "../src/report-types";
import { actor, other, type Move, type Seat } from "../src/game";
import { automaticCheck } from "../src/match";
import {
  account,
  band,
  bind,
  identity,
  queueInfo,
  releasePolicy,
  settle,
  type Policy,
} from "./ranked";
import {
  begin,
  entry,
  deck,
  advance,
  project,
  finish,
  tick,
  wakeAt,
  history,
  type Table,
} from "./rules";

let pool: Pool;
function db() {
  if (!pool) {
    const url = new URL(process.env.DATABASE_URL!.trim());
    url.searchParams.set("sslmode", "verify-full");
    pool = new Pool({
      connectionString: url.href,
      max: 4,
      connectionTimeoutMillis: 8000,
      idleTimeoutMillis: 12000,
    });
    pool.on("error", () => console.error("Connection interrupted"));
  }
  return pool;
}

const credentials = {
  token: z.string().regex(/^[a-f0-9]{64}$/),
  version: z.literal(1),
};
const report = z.strictObject({
  ...credentials,
  op: z.literal("report"),
  requestId: z.string().uuid(),
  category: z.enum(reportCategories),
  source: z.enum(["menu", "match"]),
  details: z
    .string()
    .trim()
    .min(1)
    .max(reportLimit)
    .refine((s) => !s.includes("\0")),
});
const request = z.object({
  ...credentials,
  op: z.enum([
    "account",
    "register",
    "recover",
    "find",
    "sync",
    "cancel",
    "accept",
    "move",
    "surrender",
    "leave",
  ]),
  match: z.string().uuid().optional(),
  rev: z.number().int().min(0).max(2147483647).optional(),
  cursor: z.number().int().min(0).max(2147483647).optional(),
  requestId: z.string().uuid().optional(),
  selection: entry.optional(),
  code: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  ranked: z.boolean().optional(),
  rules: z.string().max(64).optional(),
  moves: z
    .array(z.object({ kind: z.string() }).passthrough())
    .max(24)
    .optional(),
});
export type Database = {
  connect(): Promise<{
    query(
      sql: string,
      values?: unknown[],
    ): Promise<{ rowCount: number | null; rows: Record<string, any>[] }>;
    release(): void;
  }>;
};
async function submitReport(input: unknown, database?: Database) {
  const parsed = report.safeParse(input);
  if (!parsed.success) return { status: "invalid-report" } as const;
  const { token, requestId, category, details, source } = parsed.data;
  const reporter = createHash("sha256")
    .update("report:" + token)
    .digest("hex");
  const c = await (database ?? db()).connect();
  try {
    await c.query("BEGIN");
    // Serialize retries and the rolling quota for this guest across server instances.
    await c.query("SELECT pg_advisory_xact_lock(746382, hashtext($1))", [
      reporter,
    ]);
    const prior = await c.query(
      "SELECT category, details, source FROM vo_reports WHERE reporter_hash=$1 AND request_id=$2",
      [reporter, requestId],
    );
    const saved = prior.rows[0];
    if (saved) {
      await c.query("COMMIT");
      return saved.category === category &&
        saved.details === details &&
        saved.source === source
        ? ({ status: "reported" } as const)
        : ({ status: "invalid-report" } as const);
    }
    const result = await c.query(
      `INSERT INTO vo_reports(reporter_hash,request_id,category,details,source)
       SELECT $1,$2,$3,$4,$5
       WHERE (SELECT count(*) FROM vo_reports
         WHERE reporter_hash=$1 AND created_at > now() - interval '10 minutes') < 5
       RETURNING id`,
      [reporter, requestId, category, details, source],
    );
    await c.query("COMMIT");
    return result.rowCount
      ? ({ status: "reported" } as const)
      : ({ status: "report-limit" } as const);
  } catch (error) {
    await c.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    c.release();
  }
}
export async function handle(
  input: unknown,
  database?: Database,
  policy: Policy = releasePolicy,
) {
  if (
    typeof input === "object" &&
    input &&
    "op" in input &&
    input.op === "report"
  )
    return submitReport(input, database);
  const msg = request.parse(input);
  const decision = msg.op === "move" || msg.op === "surrender";
  if (
    decision &&
    (!msg.match ||
      msg.rev === undefined ||
      !msg.requestId ||
      (msg.op === "move" && !msg.moves?.length))
  )
    throw Error("Missing decision");
  const guest = createHash("sha256").update(msg.token).digest("hex");
  const profile =
    msg.op === "account" || msg.op === "register" || msg.op === "recover";
  if (
    (profile && !policy.results) ||
    (msg.op === "find" && msg.ranked && (!policy.ranked || !policy.results))
  )
    return { status: "disabled" } as const;
  if (msg.op === "find") {
    if (msg.ranked && msg.rules !== policy.rules) throw Error("Rules changed");
    if (!msg.selection) throw Error("Choose deck");
    deck(msg.selection);
  }
  const c = await (database ?? db()).connect();
  try {
    if (profile) {
      await c.query(
        msg.op === "account"
          ? "BEGIN ISOLATION LEVEL REPEATABLE READ"
          : "BEGIN",
      );
      if (msg.op === "register" || msg.op === "recover") {
        if (
          (!policy.ranked && msg.op === "register") ||
          !msg.code ||
          msg.code === msg.token ||
          !(await bind(c, guest, msg.op, msg.code))
        ) {
          await c.query("ROLLBACK");
          return { status: "denied" } as const;
        }
      }
      const data = await account(
        c,
        await identity(c, guest),
        Date.now(),
        policy,
      );
      await c.query("COMMIT");
      return data;
    }
    const player = policy.results ? await identity(c, guest) : guest;
    if (msg.op === "find" && msg.ranked && player === guest)
      return { status: "identity" } as const;
    // The common idle board check needs just one small indexed read across instances.
    if (
      msg.op === "sync" &&
      msg.match &&
      msg.rev !== undefined &&
      msg.cursor !== undefined
    ) {
      const fresh = await c.query(
        "SELECT 1 FROM vo_games g JOIN vo_players p ON p.game=g.id WHERE p.player=$1 AND g.id=$2 AND g.revision=$3 AND g.wake_at>$4 AND g.event_cursor=$5",
        [player, msg.match, msg.rev, Date.now(), msg.cursor],
      );
      if (fresh.rowCount) return { status: "same" } as const;
    }
    await c.query("BEGIN");
    const respond = async <const T extends object>(value: T) => {
      await c.query("COMMIT");
      return value;
    };
    // A global lock only protects the short queue reservation, never a battle.
    const observe = async () =>
      (
        await c.query(
          "SELECT game, queued, entry FROM vo_players WHERE player=$1",
          [player],
        )
      ).rows[0];
    let row = await observe();
    if (!row?.game) {
      if (!row?.queued && msg.op !== "find")
        return await respond({ status: "idle" });
      await c.query("SELECT pg_advisory_xact_lock(746381)");
      if (policy.results && player !== (await identity(c, guest)))
        return await respond({ status: "superseded" });
      row = await observe();
      if (!row?.game) {
        if (
          row?.queued &&
          msg.match &&
          (decision || msg.op === "leave" || msg.op === "cancel")
        )
          return await respond({ status: "superseded" });
        if (msg.op === "cancel" || msg.op === "leave") {
          await c.query(
            "DELETE FROM vo_players WHERE player=$1 AND game IS NULL",
            [player],
          );
          return await respond({ status: "idle" });
        }
        if (!row?.queued && msg.op !== "find")
          return await respond({ status: "idle" });
        if (!row?.queued) {
          if (policy.results) {
            // Resolve abandoned games before their transient records are cleaned up.
            const stale = await c.query(
              "SELECT id, data FROM vo_games WHERE updated < now()-interval '1 day' ORDER BY updated LIMIT 16 FOR UPDATE SKIP LOCKED",
            );
            for (const game of stale.rows) {
              const table: Table = JSON.parse(game.data);
              tick(table, Date.now());
              await settle(c, game.id, table, Date.now(), policy);
              await c.query("DELETE FROM vo_players WHERE game=$1", [game.id]);
              await c.query("DELETE FROM vo_games WHERE id=$1", [game.id]);
            }
          } else {
            await c.query(
              "DELETE FROM vo_players p USING vo_games g WHERE p.game=g.id AND g.updated < now()-interval '1 day'",
            );
            await c.query(
              "DELETE FROM vo_games WHERE updated < now()-interval '1 day' AND NOT EXISTS (SELECT 1 FROM vo_players WHERE game=vo_games.id)",
            );
          }
          await c.query(
            "DELETE FROM vo_players WHERE game IS NULL AND seen < now()-interval '1 minute'",
          );
          await c.query(
            "INSERT INTO vo_players(player,entry,queued) VALUES ($1,$2,now())",
            [
              player,
              JSON.stringify(
                msg.ranked
                  ? {
                      ...msg.selection,
                      ladder: await queueInfo(c, player, Date.now(), policy),
                    }
                  : msg.selection,
              ),
            ],
          );
          row = await observe();
        }
        const own = JSON.parse(row.entry);
        const ranked = !!own.ladder;
        if (
          ranked &&
          (!policy.ranked ||
            !policy.results ||
            own.ladder.rules !== policy.rules)
        ) {
          await c.query(
            "DELETE FROM vo_players WHERE player=$1 AND game IS NULL",
            [player],
          );
          return await respond({ status: "disabled" });
        }
        const now = Date.now();
        const radius = band(now - +row.queued, policy);
        const pool =
          "SELECT player,entry,queued FROM vo_players WHERE game IS NULL AND player<>$1 AND seen>now()-interval '12 seconds'";
        const rival = ranked
          ? (
              await c.query(
                pool +
                  ` AND entry::json->'ladder'->>'rules'=$2
            AND abs((entry::json->'ladder'->>'rating')::int-$3::int) <= LEAST($4::int,
              $5::int+$6::int*floor(greatest(0,extract(epoch from (now()-queued))*1000)/$7::int))
            ORDER BY abs((entry::json->'ladder'->>'rating')::int-$3::int),queued LIMIT 1`,
                [
                  player,
                  policy.rules,
                  own.ladder.rating,
                  radius,
                  policy.band,
                  policy.increase,
                  policy.interval,
                ],
              )
            ).rows[0]
          : (
              await c.query(
                pool +
                  " AND entry::json->'ladder' IS NULL ORDER BY queued LIMIT 1",
                [player],
              )
            ).rows[0];
        if (!rival) {
          await c.query(
            "UPDATE vo_players SET seen=now() WHERE player=$1 AND seen<now()-interval '3 seconds'",
            [player],
          );
          return await respond({
            status: "searching",
            since: +row.queued,
            ranked,
            wide: ranked && radius === policy.maximum,
          });
        }
        const id = randomUUID();
        const t: Table = {
          users: [rival.player, player],
          entries: [entry.parse(JSON.parse(rival.entry)), entry.parse(own)],
          rules: policy.rules,
          season: ranked ? own.ladder.season : undefined,
          accepted: [false, false],
          deadline: Date.now() + 15000,
          revision: 0,
          at: 0,
          time: [900000, 900000],
        };
        await c.query("INSERT INTO vo_games(id,data) VALUES($1,$2)", [
          id,
          JSON.stringify(t),
        ]);
        await c.query(
          "UPDATE vo_players SET game=$1 WHERE player=ANY($2::text[])",
          [id, t.users],
        );
        return await respond({
          status: "found",
          ranked,
          match: id,
          deadline: t.deadline,
          accepted: false,
        });
      }
    }
    const id: string = row.game;
    if (msg.match && msg.match !== id)
      return await respond({ status: "superseded" });
    const result = await c.query(
      "SELECT data FROM vo_games WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!result.rowCount) return await respond({ status: "idle" });
    const t: Table = JSON.parse(result.rows[0].data);
    const i = t.users.indexOf(player) as Seat;
    if (i !== 0 && i !== 1) throw Error("Invalid seat");
    const now = Date.now();
    const save = () => {
      const wake = wakeAt(t);
      return c.query(
        "UPDATE vo_games SET data=$2,updated=now(),revision=$3,wake_at=$4,event_cursor=$5 WHERE id=$1",
        [id, JSON.stringify(t), t.revision, wake, t.events?.at(-1)?.seq ?? 0],
      );
    };
    if (!t.state) {
      if (t.season && (!policy.ranked || !policy.results || t.rules !== policy.rules)) {
        await c.query("DELETE FROM vo_players WHERE game=$1", [id]);
        await c.query("DELETE FROM vo_games WHERE id=$1", [id]);
        return await respond({status:"disabled"});
      }
      const cancel = msg.op === "cancel" && (!msg.match || msg.match === id);
      if (now >= t.deadline || cancel) {
        for (const j of [0, 1]) {
          const args = [t.users[j], id];
          if (t.accepted[j] && !(cancel && j === i))
            await c.query(
              "UPDATE vo_players SET game=NULL,seen=now() WHERE player=$1 AND game=$2",
              args,
            );
          else
            await c.query(
              "DELETE FROM vo_players WHERE player=$1 AND game=$2",
              args,
            );
        }
        await c.query("DELETE FROM vo_games WHERE id=$1", [id]);
        if (t.accepted[i] && !cancel)
          return await respond({ status: "searching", since: +row.queued });
        return await respond({ status: "idle" });
      }
      if (msg.op === "accept" && msg.match === id) {
        t.accepted[i] = true;
        if (t.accepted.every(Boolean)) {
          if (t.season)
            t.season = (await queueInfo(c, player, now, policy)).season;
          begin(t, now);
        }
        await save();
      }
      if (!t.state)
        return await respond({
          status: "found",
          ranked: !!t.season,
          match: id,
          deadline: t.deadline,
          accepted: t.accepted[i],
        });
    }
    const prev = t.revision;
    tick(t, now);
    let rejected = false;
    if (decision) {
      // The game row lock protects the check, command, receipt and snapshot.
      // A duplicate always receives today's board, never an old stored projection.
      const fingerprint = createHash("sha256")
        .update(JSON.stringify([id, player, i, msg.rev, msg.op, msg.moves]))
        .digest("hex");
      const receipt = await c.query(
        "SELECT fingerprint FROM vo_decisions WHERE game=$1 AND request_id=$2",
        [id, msg.requestId],
      );
      if (receipt.rowCount) {
        if (receipt.rows[0].fingerprint !== fingerprint)
          throw Error("Request conflict");
      } else if (
        msg.rev !== prev ||
        msg.rev !== t.revision ||
        t.state.phase === "over" ||
        (msg.op === "move" && automaticCheck(t.state))
      ) {
        rejected = true;
      } else {
        if (msg.op === "surrender") {
          if (!automaticCheck(t.state))
            t.time[actor(t.state)] -= Math.max(0, now - t.at);
          finish(t, i, "Surrender");
        } else advance(t, i, msg.moves as Move[], now);
        await c.query(
          "INSERT INTO vo_decisions(game,request_id,fingerprint) VALUES($1,$2,$3)",
          [id, msg.requestId, fingerprint],
        );
      }
    }
    if (t.revision !== prev) {
      await save();
      if (policy.results && t.state.phase === "over")
        await settle(c, id, t, now, policy);
    }
    if (t.state.phase === "over" && msg.op === "leave" && msg.match === id) {
      await c.query("DELETE FROM vo_players WHERE player=$1 AND game=$2", [
        player,
        id,
      ]);
      return await respond({ status: "idle" });
    }
    const log = history(t, msg.match === id ? msg.cursor : undefined);
    if (
      msg.op === "sync" &&
      msg.match === id &&
      msg.rev === t.revision &&
      msg.cursor === log.cursor
    )
      return await respond({ status: "same" });
    return await respond({
      status: "playing",
      ranked: !!t.season,
      match: id,
      seat: i,
      rev: t.revision,
      rejected,
      ...log,
      opponent: t.entries[other(i)].profile,
      serverTime: Date.now(),
      time: [t.time[i], t.time[other(i)]],
      at: t.at,
      running:
        t.state.phase === "over" || automaticCheck(t.state)
          ? -1
          : actor(t.state) === i
            ? 0
            : 1,
      ...project(t.state, i),
    });
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
