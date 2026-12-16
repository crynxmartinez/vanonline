import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { builtins } from "../src/workshop";
import { isolated } from "./isolated";
import { handle } from "./store";
import {
  privatePolicy,
  schedule,
  ratingDelta,
  band,
  voidServerFault,
  account,
  settle,
  type Policy,
} from "./ranked";
import { createTransport } from "./transport";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { io } from "socket.io-client";
import {
  duel,
  guard,
  pass,
  strike,
  play,
} from "../src/test-support/battle-scene";
import { advance } from "./rules";
import type { Update } from "../src/online";

let database: Awaited<ReturnType<typeof isolated>>;
beforeAll(async () => {
  database = await isolated();
}, 60000);
afterAll(async () => {
  await database?.close();
});
const keys = Array.from({ length: 13 }, () => randomBytes(32).toString("hex"));
const secret = () => randomBytes(32).toString("hex");
const request = (
  i: number,
  op: string,
  extras = {},
  policy: Policy = privatePolicy,
) => handle({ version: 1, token: keys[i], op, ...extras }, database, policy);
const find = (i: number, ranked = true, policy = privatePolicy) =>
  request(
    i,
    "find",
    {
      selection: {
        deck: builtins[i % 2],
        profile: { art: 1, name: "Player" + i },
      },
      ranked,
      rules: privatePolicy.rules,
    },
    policy,
  );
const profile = async (i: number) => {
  const p = await request(i, "account");
  if (p.status !== "account") throw Error("Account unavailable");
  return p;
};
const closed = { ...privatePolicy, ranked: false };

it("accepts a casual game across a populated upgrade and a feature rollback", async () => {
  // This database is the private in-memory PGlite instance from beforeAll.
  const migration = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  await database.exec("DROP TABLE vo_sessions, vo_grants, vo_daily, vo_changes, vo_ratings, vo_results, vo_voided, vo_accounts");
  const legacy = { ...closed, results: false, rewards: false };
  await find(8, false, legacy);
  const offered = await find(2, false, legacy);
  if (!("match" in offered)) throw Error("Missing pre-upgrade match");
  const { match } = offered;
  await request(8, "accept", { match }, legacy);
  await database.exec(migration);
  expect(await request(2, "accept", { match })).toMatchObject({status: "playing"});
  expect(await request(8, "sync", { match }, legacy)).toMatchObject({status: "playing"});
  await request(8, "surrender", {match,rev:0,requestId:randomUUID()}, legacy);
  for (const i of [8,2]) await request(i, "leave", { match }, legacy);
}, 60000);

it("widens only when both accounts have waited and voids a declined offer", async () => {
  for (const i of [9, 10]) await request(i, "register", { code: secret() });
  expect(await find(9, true, { ...privatePolicy, starting: 1300 })).toMatchObject({ status: "searching", wide: false });
  expect(await find(10)).toMatchObject({ status: "searching" });
  await database.exec("UPDATE vo_players SET queued=now()-interval '3 minutes' WHERE game IS NULL AND entry::jsonb->'ladder'->>'rating'='1300'");
  expect(await request(9, "sync")).toMatchObject({ status: "searching", wide: true });
  await database.exec("UPDATE vo_players SET queued=now()-interval '3 minutes' WHERE game IS NULL");
  const found = await request(10, "sync");
  if (!("match" in found)) throw Error("No wide match");
  await request(9, "cancel", { match: found.match });
  expect(await request(10, "sync")).toMatchObject({ status: "idle" });
  expect(await profile(10)).toMatchObject({ xp: 0, placements: 0 });
});

it("closes an unstarted ranked offer on rollback and releases both profiles",async()=>{
  for(const i of [11,12]) await request(i,"register",{code:secret()});
  await find(11);
  const offer=await find(12);
  if(!("match" in offer)) throw Error("No ranked offer");
  const {match}=offer;
  await request(11,"accept",{match});
  expect(await request(12,"accept",{match},closed)).toMatchObject({status:"disabled"});
  expect(await request(11,"sync")).toMatchObject({status:"idle"});
  expect(await request(12,"sync")).toMatchObject({status:"idle"});
});

it("locks new entries, keeps guests separate and requires proof before recovery", async () => {
  const code = secret();
  expect(
    await request(0, "account", {}, { ...closed, results: false }),
  ).toEqual({ status: "disabled" });
  expect(await find(0)).toMatchObject({ status: "identity" });
  expect(await request(0, "register", { code })).toMatchObject({
    status: "account",
    registered: true,
  });
  expect(await request(1, "recover", { code: secret() })).toMatchObject({
    status: "denied",
  });
  expect(await request(1, "recover", { code })).toMatchObject({
    status: "account",
    registered: true,
  });
  expect(await find(0, true, closed)).toMatchObject({ status: "disabled" });
  await expect(
    request(0, "find", {
      ranked: true,
      rules: "old",
      selection: { profile: { art: 1, name: "Test" }, deck: builtins[0] },
    }),
  ).rejects.toThrow();
  await expect(
    request(0, "find", {
      ranked: true,
      rules: privatePolicy.rules,
      selection: {
        profile: { art: 1, name: "Test" },
        deck: { ...builtins[0], ride: builtins[1].ride },
      },
    }),
  ).rejects.toThrow();
  await expect(request(0, "award", { xp: 500 })).rejects.toThrow();
  expect(await find(2, false)).toMatchObject({ status: "searching" });
  expect(await find(0)).toMatchObject({ status: "searching" });
  expect(await find(1)).toMatchObject({ status: "searching" });
  await request(2, "cancel");
  await request(1, "cancel");
  expect(await request(0, "sync")).toEqual({ status: "idle" });
});
it("settles once when entry closes, preserves both ratings and outlives game deletion", async () => {
  await request(3, "register", { code: secret() });
  await find(0);
  const second = await find(3);
  if (!("match" in second)) throw Error("Missing match");
  const { match } = second;
  for (const i of [0, 3]) await request(i, "accept", { match });
  const args = { match, rev: 0, requestId: randomUUID() };
  const replies = await Promise.all([
    request(0, "surrender", args, closed),
    request(1, "surrender", args, closed),
  ]);
  const a = await profile(0),
    b = await profile(3);
  expect(a).toMatchObject({ rating: 984, placements: 1, losses: 1, xp: 0 });
  expect(b).toMatchObject({ rating: 1016, placements: 1, wins: 1, xp: 0 });
  for (const key of keys)
    expect(JSON.stringify([a, b, replies])).not.toContain(key);
  for (const i of [0, 3]) await request(i, "leave", { match });
  await database.exec("DELETE FROM vo_games");
  expect(await profile(1)).toEqual({ ...a, now: expect.any(Number) });
  expect(b.leaders[0].rating).toBe(1016);
});
it("persists timeout once, credits the completion day and handles rollover", async () => {
  await find(0);
  const second = await find(3);
  if (!("match" in second)) throw Error("Missing match");
  const { match } = second;
  for (const i of [0, 3]) await request(i, "accept", { match });
  const t = await database.read(match);
  t.state!.turn = 5;
  t.at = Date.now() - 999999;
  t.progress = [
    { calls: 4, blocks: 1, miracle: true },
    { calls: 0, blocks: 0, miracle: false },
  ];
  t.season = "2023-01-01";
  await database.replace(match, t);
  await Promise.all([
    request(0, "sync", { match }),
    request(3, "sync", { match }),
  ]);
  const p = await profile(0);
  expect(p.daily).toMatchObject({ matches: 1, calls: 4, blocks: 1 });
  expect(p.achievements).toContain("miracle");
  expect(p.xp).toBeGreaterThan(0);
  expect(p.placements).toBe(1);
  expect(await profile(1)).toEqual({ ...p, now: expect.any(Number) });
  expect(
    (await database.exec("SELECT * FROM vo_results"))[0].rows,
  ).toHaveLength(2);
  const c = await database.connect();
  try {
    const tomorrow = Date.now() + 86400000;
    await settle(c, match, await database.read(match), tomorrow, privatePolicy);
    const future = await account(c, t.users[0], tomorrow, privatePolicy);
    expect(future.xp).toBe(p.xp);
    expect(future.daily).toMatchObject({ matches: 0, calls: 0, blocks: 0 });
  } finally {
    c.release();
  }
  for (const i of [0, 3]) await request(i, "leave", { match });
});
it("uses symmetric Elo and capped gradual widening", () => {
  expect(ratingDelta(1000, 1000, true, privatePolicy)).toBe(16);
  expect(band(0, privatePolicy)).toBe(100);
  expect(band(20000, privatePolicy)).toBe(150);
  expect(band(900000, privatePolicy)).toBe(400);
  const { ends, season } = schedule(Date.now(), privatePolicy);
  expect(schedule(ends, privatePolicy).season).not.toBe(season);
});

it("connects two ranked Socket.IO clients and restores guard and trigger decisions without replaying the payment", async () => {
  const { server, io: hub } = createTransport((input) =>
    handle(input, database, privatePolicy),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error("No port");
  const origin = "http://127.0.0.1:" + addr.port;
  const clients = [4, 5].map(() =>
    io(origin, {
      transports: ["websocket"],
      path: "/api/fight",
      forceNew: true,
      addTrailingSlash: false,
    }),
  );
  const ws = (seat: number, op: string, extra = {}): Promise<Update> =>
    clients[seat].timeout(8000).emitWithAck("play", {
      version: 1,
      token: keys[4 + seat],
      op,
      ...extra,
    });
  try {
    let match = "";
    for (const seat of [0, 1]) {
      expect(await ws(seat, "register", { code: secret() })).toMatchObject({
        registered: true,
      });
      const res = await ws(seat, "find", {
        ranked: true,
        rules: privatePolicy.rules,
        selection: {
          profile: { name: "Test" + seat, art: 1 },
          deck: builtins[seat],
        },
      });
      expect(res.status).toBe(seat === 0 ? "searching" : "found");
      match = res.match;
    }
    for (const seat of [0, 1]) await ws(seat, "accept", { match });
    const fixture = await database.read(match);
    expect(fixture.rules).toBe(privatePolicy.rules);
    fixture.state = play(duel(), strike());
    await database.replace(match, fixture);
    const restore = async (seat: number) => {
      const before = await ws(seat, "sync", { match });
      clients[seat].disconnect();
      clients[seat].connect();
      const after = await ws(seat, "sync", { match });
      expect(after).toMatchObject({
        moves: before.moves,
        at: before.at,
        rev: before.rev,
        time: before.time,
        ranked: true,
      });
      expect(after.moves.length).toBeGreaterThan(0);
      return after;
    };
    await restore(0);
    const args = {
      match,
      rev: 0,
      requestId: randomUUID(),
      moves: [guard, { ...guard, id: "private-1" }, pass],
    };
    const payment = await ws(0, "move", args);
    expect(payment.rev).toBe(1);
    expect(await ws(0, "move", args)).toMatchObject({
      rev: 1,
      events: payment.events,
    });
    const seen = await ws(1, "sync", { match, rev: 1, cursor: 0 });
    expect(seen.events).toEqual(payment.events);
    expect(JSON.stringify(seen)).not.toContain("private-2");
    const next = await database.read(match);
    expect(next.progress?.[0].blocks).toBe(1);
    next.state = play(duel(true), strike(1), guard, pass, { kind: "reveal" });
    await database.replace(match, next);
    const trigger = await restore(1);
    expect(trigger.moves.some((m) => m.kind === "power")).toBe(true);
    const result = await ws(1, "surrender", {
      match,
      rev: trigger.rev,
      requestId: randomUUID(),
    });
    expect(result.state.winner).toBe(1);
    expect((await ws(0, "sync", { match })).state.winner).toBe(0);
    expect(await profile(4)).toMatchObject({
      rating: 1016,
      xp: 50,
      daily: { matches: 1, blocks: 1 },
    });
    expect(await profile(5)).toMatchObject({ rating: 984, xp: 25 });
  } finally {
    clients.forEach((c) => c.disconnect());
    await hub.close();
  }
}, 60000);

it("counts actual calls and sixth Heal from the rules transition and ignores a failed check", async () => {
  await find(6, false);
  const offer = await find(7, false);
  if (!("match" in offer)) throw Error("No match");
  const match = offer.match;
  for (const i of [6, 7]) await request(i, "accept", { match });
  const t = await database.read(match);
  t.state = duel();
  t.state.active = 0;
  t.state.phase = "main";
  advance(t, 0, [{ kind: "deploy", id: "private-4", slot: 0 }], Date.now());
  expect(t.progress?.[0].calls).toBe(1);
  const start = duel(),
    p = start.players[0];
  p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
  for (const key of [42, 53]) {
    p.deck.push({ id: "check" + key, key });
    t.state = play(start, strike(), pass, { kind: "reveal" });
    if (key === 53) {
      advance(t, 0, [{ kind: "power", slot: 1 }], Date.now());
      advance(t, 0, [{ kind: "heal", slot: 0 }], Date.now());
    } else advance(t, 0, [{ kind: "collect" }], Date.now());
    expect(t.progress?.[0].miracle).toBe(key === 53);
  }
  await voidServerFault(database, match);
  expect(await request(6, "sync")).toEqual({ status: "idle" });
  expect((await database.exec("SELECT game FROM vo_voided"))[0].rows).toEqual([
    { game: match },
  ]);
  expect((await profile(6)).xp).toBe(0);
  const snapshot = await database.snapshot();
  await database.close();
  database = await isolated(snapshot);
  expect((await database.exec("SELECT game FROM vo_voided"))[0].rows).toEqual([
    { game: match },
  ]);
}, 60000);
it("keeps the private queue closed during rollback while casual Find Match works", async () => {
  for (const i of [6, 7]) await request(i, "register", { code: secret() });
  expect(await find(6, true, closed)).toMatchObject({ status: "disabled" });
  await find(6, false, closed);
  const offer = await find(7, false, closed);
  if (!("match" in offer)) throw Error("Missing casual match");
  for (const i of [6, 7])
    await request(i, "accept", { match: offer.match }, { ...closed });
  await request(
    7,
    "surrender",
    { match: offer.match, rev: 0, requestId: randomUUID() },
    closed,
  );
  expect(await profile(6)).toMatchObject({
    wins: 1,
    rating: 1000,
    placements: 0,
    xp: 0,
  });
  expect(await profile(7)).toMatchObject({
    losses: 1,
    rating: 1000,
    placements: 0,
    xp: 0,
  });
});
