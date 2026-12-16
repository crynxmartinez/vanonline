import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { isolated } from "./isolated";
import { handle } from "./store";
import { reportCategories, reportLimit } from "../src/report-types";

let db: Awaited<ReturnType<typeof isolated>>;
beforeAll(async () => { db = await isolated(); }, 60000);
afterAll(async () => { await db?.close(); });

function sample() {
  return {
    op: "report", version: 1, token: "b".repeat(64), requestId: randomUUID(),
    source: "match", category: "combo", details: "  A player's combo\nLoop on turn 3  ",
  };
}

it("rejects malformed reports and unrequested private data", async () => {
  for (const bad of [
    { category: "fake" }, { details: "   " }, { details: "x".repeat(reportLimit + 1) },
    { details: "a\0b" }, { source: "home" }, { requestId: null }, { token: "" },
    { moves: [] }, { hand: ["private"] },
  ]) {
    expect(await handle({ ...sample(), ...bad }, db)).toEqual({ status: "invalid-report" });
  }
});

it("commits a private report once, keeps it across restart and never joins the queue", async () => {
  const first = sample();
  const submit = () => handle(first, db);
  expect(await Promise.all([submit(), submit()])).toEqual([{ status: "reported" }, { status: "reported" }]);
  const snapshot = await db.snapshot();
  await db.close();
  db = await isolated(snapshot);
  expect(await submit()).toEqual({ status: "reported" });
  expect(await handle({ ...first, details: "changed" }, db)).toEqual({ status: "invalid-report" });
  const [reports, players] = await db.exec("SELECT * FROM vo_reports; SELECT * FROM vo_players");
  expect(reports.rows).toHaveLength(1);
  expect(reports.rows[0]).toMatchObject({
    category: "combo", source: "match", details: first.details.trim(),
    reporter_hash: expect.stringMatching(/^[a-f0-9]{64}$/), created_at: expect.anything(),
  });
  expect(JSON.stringify(reports.rows)).not.toContain(first.token);
  expect(players.rows).toHaveLength(0);
}, 60000);

it("accepts all categories and limits new reports without blocking retries or other guests", async () => {
  const requests = reportCategories.map(category => ({ ...sample(), source: "menu", token: "c".repeat(64), category }));
  for (const item of requests.slice(0, 5))
    expect(await handle(item, db)).toEqual({ status: "reported" });
  expect(await handle(requests[5], db)).toEqual({ status: "report-limit" });
  expect(await handle(requests[0], db)).toEqual({ status: "reported" });
  expect(await handle({ ...requests[5], token: "d".repeat(64) }, db)).toEqual({ status: "reported" });
  await db.exec("UPDATE vo_reports SET created_at = now() - interval '11 minutes'");
  expect(await handle(requests[5], db)).toEqual({ status: "reported" });
});
