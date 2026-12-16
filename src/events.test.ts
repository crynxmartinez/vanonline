import { it, expect } from "vitest";
import { apply, legal, practice, ready } from "./game";
import { publicEvents, Journal } from "./events";
import { passCount } from "./guard-help";
it("orders a committed activation before its payment and effect and keeps previews out", () => {
  const s = practice(4, 8),
    use = legal(s).find((m) => m.kind === "skill" && m.effect === "ignite")!;
  const j = new Journal(),
    after = apply(s, use);
  expect(j.rows).toHaveLength(0);
  j.commit(s, after, use);
  expect(j.rows[0]).toMatchObject({ kind: "skill", seat: 0, key: 4, seq: 1 });
  expect(
    j.rows.some((e) => e.kind === "cost" && e.text.includes("Flip 3")),
  ).toBe(true);
  expect(j.rows.some((e) => e.kind === "power")).toBe(true);
  expect(JSON.stringify(after)).not.toContain('"rows"');
  j.reset();
  expect(j.rows).toHaveLength(0);
});
it("does not serialize hidden cards, instance IDs, private prompts or raw logs", () => {
  const s = practice(7, 8),
    next = structuredClone(s);
  next.log.push("private sentinel");
  next.players[0].hand.push({ key: 4, id: "private sentinel" });
  next.players[1].damage.push({ key: 4, id: "private sentinel", up: false });
  const rows = publicEvents(s, next, { kind: "main" });
  expect(JSON.stringify(rows)).not.toMatch(/sentinel|Overlord|"key":4/i);
});
it("shows only revealed identities and records source leaving and field modifiers expiring", () => {
  const s = practice(4, 8),
    next = structuredClone(s);
  next.check = { key: 4, id: "private" };
  s.players[0].field[1]!.bonus = 5;
  s.players[0].field[0] = ready({ key: 7, id: "origin" });
  next.players[0].field[0] = null;
  const rows = publicEvents(s, next, { kind: "reveal" });
  expect(rows.some((e) => e.kind === "reveal" && e.key === 4)).toBe(true);
  expect(rows.some((e) => e.kind === "move" && e.key === 7)).toBe(true);
  expect(rows.some((e) => e.kind === "power" && e.text.includes("-5"))).toBe(
    true,
  );
  expect(JSON.stringify(rows)).not.toMatch(/private|origin/);
});
it("records the live formation bonus and its expiry without logging a hidden name", () => {
  const s = practice(1, 8);
  s.players[0].field[1] = ready({ key: 1, id: "alfred-copy" });
  s.players[0].field[0] = null;
  const next = structuredClone(s);
  next.players[0].field[0] = ready({ key: 42, id: "ally-copy" });
  const change = publicEvents(s, next, { kind: "main" });
  expect(change).toContainEqual(
    expect.objectContaining({
      kind: "power",
      key: 1,
      text: expect.stringContaining("+2K"),
    }),
  );
  const end = structuredClone(next);
  end.active = 1;
  end.turn++;
  expect(publicEvents(next, end, { kind: "main" })).toContainEqual(
    expect.objectContaining({
      kind: "power",
      key: 1,
      text: expect.stringContaining("expired"),
    }),
  );
});
it("forecasts two drive checks with equal power hitting", () => {
  expect(
    [0, 15, 20, 25].map((shield) => passCount(23, 11 + shield, 2)),
  ).toEqual([
    "Would hit",
    "One to pass",
    "Two to pass",
    "No pass from triggers",
  ]);
  expect(passCount(23, 23, 2)).toBe("Would hit");
});
