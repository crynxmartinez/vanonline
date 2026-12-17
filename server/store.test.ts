import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
vi.mock("../src/visuals", () => ({}));
import { isolated } from "./isolated";
import { handle } from "./store";
import { builtins } from "../src/workshop";
import type { Table } from "./rules";
import { io } from "socket.io-client";
import { once } from "node:events";
import { createTransport } from "./transport";
import { routePosition } from "../src/routes";
import { onlineMoves } from "../src/game";
import { preparePayment } from "../src/payment";
import { exchange, mergeHistory, type Update } from "../src/online";

const player = (i: number) => ({
  version: 1,
  token: String(i + 1).repeat(64),
});
const find = (i: number) => ({
  ...player(i),
  op: "find",
  selection: { profile: { name: "Test" + i, art: 1 }, deck: builtins[i % 2] },
});
let database: Awaited<ReturnType<typeof isolated>>;
beforeAll(async () => {
  database = await isolated();
}, 60000);
afterAll(async () => {
  await database?.close();
});

async function start(n = 0) {
  expect(await handle(find(n), database)).toMatchObject({
    status: "searching",
  });
  expect(await handle(find(n), database)).toMatchObject({
    status: "searching",
  });
  const found = await handle(find(n + 1), database);
  if (!("match" in found)) throw Error("No match");
  const match = found.match;
  for (const i of [n, n + 1])
    await handle({ ...player(i), match, op: "accept" }, database);
  return match;
}
it("syncs independent board and event cursors and deduplicates simultaneous commands across a restart", async () => {
  const match = await start();
  const beforeReport = await database.read(match);
  expect(await handle({
    ...player(0), op: "report", source: "match", category: "bug",
    requestId: randomUUID(), details: "Test reporting during a live game.",
  }, database)).toEqual({ status: "reported" });
  expect(await database.read(match)).toEqual(beforeReport);
  const sync = (i: number, rev?: number, cursor?: number) =>
    handle({ ...player(i), match, op: "sync", rev, cursor }, database);
  const board = await sync(0);
  if (!("state" in board)) throw Error("No board");
  const seat = board.state.active;
  const msg = {
    ...player(seat),
    match,
    op: "move",
    requestId: randomUUID(),
    rev: 0,
    moves: [{ kind: "first", seat: 0 }],
  };
  const replies = await Promise.all([
    handle(msg, database),
    handle(msg, database),
  ]);
  const first = replies[0];
  if (!("events" in first)) throw Error("No events");
  expect(first).toMatchObject({
    rev: 1,
    oldest: 1,
    events: [{ seq: 1 }, { seq: 2 }],
  });
  expect(replies[1]).toMatchObject({
    rev: 1,
    events: first.events,
    at: first.at,
    time: first.time,
  });
  expect(await sync(0, 1, 2)).toEqual({ status: "same" });
  expect(await sync(1, 1, 1)).toMatchObject({
    rev: 1,
    events: [first.events[1]],
  });
  expect(await sync(1, 1)).toMatchObject({
    rev: 1,
    events: first.events,
    reset: true,
  });
  await database.exec("UPDATE vo_games SET wake_at=0");
  expect(await sync(1, 1, 2)).toEqual({ status: "same" });
  expect(await sync(0, 1, 0)).toMatchObject({ rev: 1, events: first.events });
  expect(await sync(0, 1, 99)).toMatchObject({
    rev: 1,
    events: first.events,
    reset: true,
  });

  const image = await database.snapshot();
  await database.close();
  database = await isolated(image);
  await expect(
    handle({ ...msg, moves: [{ kind: "first", seat: 1 }] }, database),
  ).rejects.toThrow("Request conflict");
  await expect(
    handle({ ...msg, ...player(1 - seat) }, database),
  ).rejects.toThrow("Request conflict");
  expect(await handle(msg, database)).toMatchObject({
    rev: 1,
    events: first.events,
    at: first.at,
    time: first.time,
  });
  expect(
    await handle({ ...msg, requestId: randomUUID() }, database),
  ).toMatchObject({ rev: 1, rejected: true });
  await expect(
    handle({ ...msg, requestId: undefined }, database),
  ).rejects.toThrow();

  const table: Table = await database.read(match);
  table.events = first.events.map((e) => ({ ...e, seq: e.seq + 240 }));
  await database.replace(match, table);
  expect(await sync(1, 1, 1)).toMatchObject({
    rev: 1,
    events: table.events,
    oldest: 241,
    reset: true,
  });
  expect(await sync(0, 1, 241)).toMatchObject({
    rev: 1,
    events: [table.events[1]],
    oldest: 241,
    reset: false,
  });
  await database.exec("UPDATE vo_games SET wake_at=0");
  table.at = Date.now() - 900001;
  await database.replace(match, table);
  const ended = await sync(0, 1, 242);
  expect(ended).toMatchObject({
    rev: 2,
    state: { phase: "over", winner: 1 },
    events: [{ seq: 243 }],
    running: -1,
  });
  expect(await sync(1)).toMatchObject({
    rev: 2,
    state: { phase: "over", winner: 0 },
  });
  expect(await handle(msg, database)).toMatchObject({
    rev: 2,
    state: { phase: "over" },
  });
}, 60000);

it("recovers Stern's lost payment reply across WebSocket and HTTP without paying twice", async () => {
  const match = await start(2);
  const fixture = await database.read(match);
  fixture.state = routePosition(2);
  const hidden = fixture.state.players[0].hand[2].id;
  fixture.state.log.push("raw-log-sentinel");
  await database.replace(match, fixture);
  const { server, io: hub } = createTransport((input) =>
    handle(input, database),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw Error("Expected loopback TCP");
  const origin = "http://127.0.0.1:" + address.port;
  const socket = io(origin, {
    transports: ["websocket"],
    path: "/api/fight",
    addTrailingSlash: false,
  });
  const ws = (msg: unknown): Promise<Update> =>
    socket.timeout(4000).emitWithAck("play", msg);
  const http = async (msg: unknown): Promise<Update> => {
    const response = await fetch(origin + "/api/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(msg),
    });
    expect(response.status).toBe(200);
    return response.json();
  };
  const sync = (n: number) => ({ ...player(n), op: "sync", match });
  const submit = (n: number, rev: number, moves: unknown[]) => ({
    ...player(n),
    match,
    op: "move",
    rev,
    requestId: randomUUID(),
    moves,
  });
  // Keep the 500ms reveal timer independent of the test machine's load.
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now());
  try {
    const strike = await ws(
      submit(2, 0, [{ kind: "strike", from: 1, to: 1, boost: true }]),
    );
    expect(strike).toMatchObject({
      rev: 1,
      seat: 0,
      state: { phase: "guard" },
    });
    const guard = await http(sync(3));
    expect(guard).toMatchObject({
      rev: 1,
      seat: 1,
      state: { phase: "guard" },
      events: strike.events,
    });
    expect(guard.moves).toContainEqual({ kind: "pass" });
    expect(JSON.stringify(guard)).not.toContain(hidden);
    expect(JSON.stringify(guard)).not.toContain("raw-log-sentinel");
    expect(mergeHistory([], guard)[0].seat).toBe(1);
    expect(mergeHistory([], strike)[0].seat).toBe(0);
    expect(await http(submit(3, 1, [{ kind: "pass" }]))).toMatchObject({
      rev: 2,
    });
    for (let rev = 3; rev <= 6; rev++) {
      const t = await database.read(match);
      t.at = Date.now() - (rev % 2 ? 500 : 1250);
      await database.replace(match, t);
      const check = await (rev % 2 ? http : ws)(sync(2));
      expect(check.rev).toBe(rev);
      if (rev % 2) expect(check.events.at(-1)?.kind).toBe("reveal");
      if (rev === 6) {
        onlineMoves.set(check.state, check.moves);
        expect(
          preparePayment(
            check.state,
            check.state.players[0].damage.map((c) => c.id),
          )?.events.length,
        ).toBe(2);
      }
    }
    const pay = submit(
      2,
      6,
      [1, 0, 0, 0].map((value) => ({ kind: "pick", value })),
    );
    const fallback: string[] = [];
    const paid = await exchange(
      pay,
      async (msg) => {
        await ws(msg);
        throw Error("lost acknowledgement");
      },
      async (msg) => {
        fallback.push(msg.op);
        return http(msg);
      },
      () => {},
    );
    expect(fallback).toEqual(["sync"]);
    expect(paid.rev).toBe(7);
    const [again, rival] = await Promise.all([http(pay), ws(sync(3))]);
    for (const reply of [again, rival]) {
      expect(reply.events).toEqual(paid.events);
      expect(reply.rev).toBe(7);
      expect(reply.at).toBe(paid.at);
      expect(JSON.stringify(reply.events)).not.toContain("S0-");
    }
    expect(JSON.stringify(rival)).not.toContain(hidden);
    const p = paid.state.players[0];
    expect(p.damage.map((c) => c.up)).toEqual([false, false]);
    expect(rival.state.players[1].damage.map((c) => c.key)).toEqual([0, 0]);
    expect(p.drop.length).toBe(2);
    expect(p.field[1]).toMatchObject({ rest: false, singleDrive: true });
    expect(p.field[4]).toMatchObject({ rest: false, bonus: 8 });
    expect(rival.moves).toContainEqual({ kind: "reveal" });
    const attempts: string[] = [];
    const surrender = {
      ...player(3),
      match,
      op: "surrender",
      rev: 7,
      requestId: randomUUID(),
    };
    const ended = await exchange(
      surrender,
      async () => {
        throw Error("never reached server");
      },
      async (msg) => {
        attempts.push(msg.op);
        if (msg.op !== "sync") expect(msg).toEqual(surrender);
        return http(msg);
      },
      () => {},
    );
    expect(attempts).toEqual(["sync", "surrender"]);
    expect(ended.state.phase).toBe("over");
    expect(await ws(sync(2))).toMatchObject({ rev: 8, state: { winner: 0 } });
  } finally {
    clock.mockRestore();
    socket.disconnect();
    await hub.close();
  }
}, 60000);

it("does not cross an expired offer or a superseded game with a stale decision", async () => {
  await handle(find(4), database);
  const offer = await handle(find(5), database);
  if (!("match" in offer)) throw Error("No offer");
  const old = offer.match;
  const table = await database.read(old);
  table.deadline = Date.now() - 1;
  await database.replace(old, table);
  expect(
    await handle({ ...player(4), op: "accept", match: old }, database),
  ).toEqual({ status: "idle" });
  const match = await start(4);
  expect(match).not.toBe(old);
  expect(
    await handle(
      {
        ...player(4),
        op: "surrender",
        rev: 0,
        requestId: randomUUID(),
        match: old,
      },
      database,
    ),
  ).toEqual({ status: "superseded" });
  expect(
    await handle({ ...player(5), op: "sync", match }, database),
  ).toMatchObject({
    rev: 0,
    time: [900000, 900000],
    state: { phase: "opening" },
  });
});
