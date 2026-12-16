import { expect, test } from "vitest";
import { recommendations } from "./recommendations";
import { exportList, importList } from "./lab-lists";

test("the six recommended lists are legal independent deck exports in lesson order", () => {
  expect(recommendations.map((d) => d.nation)).toEqual([
    "Keter Sanctuary",
    "Dragon Empire",
    "Brandt Gate",
    "Dark States",
    "Stoicheia",
    "Lyrical Monasterio",
  ]);
  for (const d of recommendations) {
    const clone = importList(exportList(d), d.id);
    expect(clone).toEqual(d);
    clone.units[0][1] = 0;
    expect(d.units[0][1]).toBeGreaterThan(0);
  }
});

import { start } from "./game";
import { cards } from "./cards";
import {
  details,
  analyzerView,
  reportView,
  buildsFor,
} from "./recommendations-ui";
import { preset } from "./analyzer";

test.each(recommendations.map((d, i) => [d.name, i] as const))(
  "can launch, read, and copy %s",
  (_name, i) => {
    const original = recommendations[i];
    const clone = structuredClone(original);
    const s = start(clone.team, 42, 0, [clone, recommendations[2]]);
    expect(s.players[0].ride.map((c) => c.key)).toEqual(original.ride.slice(1));
    expect(s.players[0].deck.length + s.players[0].hand.length).toBe(50);
    expect(Object.isFrozen(original.units[0])).toBe(true);
    const view = details(i, true);
    for (const action of [
      "Try vs AI",
      "Copy &amp; Edit",
      "Practice Combo",
      "Analyze",
      "Mulligan",
      "Opening",
      "Counterplay",
      "Fallback",
    ])
      expect(view).toContain(action);
    expect(details(i, false)).not.toContain("Practice Combo");
    expect(view).toContain("artLayer");
  },
);

test("cross-clan lists remain legal, saved labels are escaped and incomplete drafts are filtered", () => {
  expect(
    new Set(recommendations[0].units.map(([key]) => cards[key].clan)).size,
  ).toBeGreaterThan(1);
  const saved = structuredClone(recommendations[2]);
  saved.name = "<img onerror=bad>";
  const builds = buildsFor([saved, { ...saved, units: [] }]);
  expect(builds.decks).toHaveLength(7);
  const html = analyzerView(builds, 2, preset(2));
  expect(html).not.toContain(saved.name);
  expect(html).toContain("&lt;img onerror=bad&gt;");
  expect(html).toContain("Dancing Wolf");
});

test("report discloses skipped trials and uncertainty, including none evaluated", () => {
  const report = {
    pieces: 50,
    start: 30,
    conditional: 30,
    evaluated: 95,
    skipped: 5,
    reasons: { "Need Flip 2": 65 },
  };
  const html = reportView(report, "Stern", preset(2));
  for (const text of ["50/95", "30/95", "5 unmeasured", "95%", "Need Flip 2"])
    expect(html).toContain(text);
  const empty = reportView(
    { ...report, evaluated: 0, skipped: 100 },
    "Stern",
    preset(2),
  );
  expect(empty).not.toMatch(/NaN|Infinity|0\/0/);
  expect(empty).toContain("100 unmeasured");
});
