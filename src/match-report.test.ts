import { it, expect } from "vitest";
import { report, performanceRows } from "./match-report";
import { beginRun, fresh, finish, record, reconstruct } from "./records";
import { builtins } from "./workshop";
import { apply } from "./game";
import { versionOf } from "./deck-version";
import { policy } from "./ai";
import { statistics } from "./review";
it("matches the committed replay, deduplicates wins, and isolates practice and deck edits", () => {
  const data = fresh(),
    d = structuredClone(builtins[1]),
    key = versionOf(d),
    r = beginRun(d, builtins[0], 2, 7409);
  let s = reconstruct(r);
  for (let i = 0; i < 900 && s.phase !== "over"; i++) {
    const m = policy(s, 2);
    record(r, s, m);
    s = apply(s, m);
  }
  expect(s.phase).toBe("over");
  finish(data, r, s);
  finish(data, r, s);
  const x = report(r);
  expect(x.successful + x.failed).toBe(
    s.battles!.filter((v) => !v.seat).length,
  );
  expect(x.last).toEqual(s.battles!.at(-1));
  expect(r.events[x.jump].move.kind).toBe("strike");
  expect(x.damage).toBeGreaterThanOrEqual(s.players[1].damage.length);
  expect(data.history.length).toBe(1);
  data.history.push({ ...r, test: true }, structuredClone(r));
  expect(statistics(data.history, "Deck revision")[0][1].total).toBe(1);
  d.name = "relabel";
  d.units.reverse();
  expect(performanceRows(data, versionOf(d))[0]).toContain("n=1");
  d.units[0][1]++;
  expect(performanceRows(data, versionOf(d))[0]).toContain("n=0");
  expect(performanceRows(data, key)[0]).toContain("n=1");
});
