import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { actor, other, type Move, type Seat } from "../src/game";
import { automaticCheck } from "../src/match";
import {
  begin,
  entry,
  deck,
  advance,
  project,
  finish,
  tick,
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

const request = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  version: z.literal(1),
  op: z.enum([
    "find",
    "sync",
    "cancel",
    "accept",
    "move",
    "surrender",
    "leave",
  ]),
  match: z.string().uuid().optional(),
  rev: z.number().int().optional(),
  selection: entry.optional(),
  moves: z
    .array(z.object({ kind: z.string() }).passthrough())
    .max(24)
    .optional(),
});
export async function handle(input: unknown) {
  const msg = request.parse(input);
  const player = createHash("sha256").update(msg.token).digest("hex");
  if (msg.op === "find") {
    if (!msg.selection) throw Error("Choose deck");
    deck(msg.selection);
  }
  const c = await db().connect();
  try {
    // The common idle board check needs just one small indexed read across instances.
    if (msg.op === "sync" && msg.match && msg.rev !== undefined) {
      const fresh = await c.query(
        "SELECT 1 FROM vo_games g JOIN vo_players p ON p.game=g.id WHERE p.player=$1 AND g.id=$2 AND g.revision=$3 AND g.wake_at>$4",
        [player, msg.match, msg.rev, Date.now()],
      );
      if (fresh.rowCount) return { status: "same" };
    }
    await c.query("BEGIN");
    const respond = async (value: object) => {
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
      row = await observe();
      if (!row?.game) {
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
          await c.query(
            "DELETE FROM vo_players p USING vo_games g WHERE p.game=g.id AND g.updated < now()-interval '1 day'",
          );
          await c.query(
            "DELETE FROM vo_games WHERE updated < now()-interval '1 day' AND NOT EXISTS (SELECT 1 FROM vo_players WHERE game=vo_games.id)",
          );
          await c.query(
            "DELETE FROM vo_players WHERE game IS NULL AND seen < now()-interval '1 minute'",
          );
          await c.query(
            "INSERT INTO vo_players(player,entry,queued) VALUES ($1,$2,now())",
            [player, JSON.stringify(msg.selection)],
          );
          row = await observe();
        }
        const rival = (
          await c.query(
            "SELECT player,entry FROM vo_players WHERE game IS NULL AND player<>$1 AND seen>now()-interval '12 seconds' ORDER BY queued LIMIT 1",
            [player],
          )
        ).rows[0];
        if (!rival) {
          await c.query(
            "UPDATE vo_players SET seen=now() WHERE player=$1 AND seen<now()-interval '3 seconds'",
            [player],
          );
          return await respond({ status: "searching", since: +row.queued });
        }
        const id = randomUUID();
        const t: Table = {
          users: [rival.player, player],
          entries: [JSON.parse(rival.entry), JSON.parse(row.entry)],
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
          match: id,
          deadline: t.deadline,
          accepted: false,
        });
      }
    }
    const id: string = row.game;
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
      const auto = t.state && automaticCheck(t.state);
      const wake = t.state
        ? t.at +
          (auto
            ? auto.kind === "reveal"
              ? 500
              : 1250
            : t.time[actor(t.state)])
        : null;
      return c.query(
        "UPDATE vo_games SET data=$2,updated=now(),revision=$3,wake_at=$4 WHERE id=$1",
        [id, JSON.stringify(t), t.revision, wake],
      );
    };
    if (!t.state) {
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
        if (t.accepted.every(Boolean)) begin(t, now);
        await save();
      }
      if (!t.state)
        return await respond({
          status: "found",
          match: id,
          deadline: t.deadline,
          accepted: t.accepted[i],
        });
    }
    const prev = t.revision;
    tick(t, now);
    if (msg.match === id && t.state.phase !== "over") {
      if (msg.op === "surrender") finish(t, i, "Surrender");
      if (
        msg.op === "move" &&
        msg.rev === t.revision &&
        !automaticCheck(t.state)
      )
        advance(t, i, msg.moves as Move[], now);
    }
    if (t.revision !== prev) await save();
    if (t.state.phase === "over" && msg.op === "leave" && msg.match === id) {
      await c.query("DELETE FROM vo_players WHERE player=$1 AND game=$2", [
        player,
        id,
      ]);
      return await respond({ status: "idle" });
    }
    if (msg.op === "sync" && msg.match === id && msg.rev === t.revision)
      return await respond({ status: "same" });
    return await respond({
      status: "playing",
      match: id,
      rev: t.revision,
      opponent: t.entries[other(i)].profile,
      time: [t.time[i], t.time[other(i)]],
      at: t.at,
      running: automaticCheck(t.state) ? -1 : actor(t.state) === i ? 0 : 1,
      ...project(t.state, i),
    });
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
