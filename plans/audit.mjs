// Run with node --import tsx plans/audit.mjs from vanonline.
import { cards, serial } from "../src/cards.ts";
import { writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const links = new Map(
  [
    ["game", ["1.CONT.0", "4.ignite"]],
    ["match", ["1.recruit", "3.scout", "16.search"]],
    [
      "audit",
      [
        "2.AUTO.0",
        "2.AUTO.1",
        "3.AUTO.0",
        "5.restore",
        "9.AUTO.0",
        "9.AUTO.1",
        "10.focus",
        "10.exchange",
        "12.ascend",
        "13.vortex",
        "14.ascend",
        "41.AUTO.0",
      ],
    ],
    [
      "coverage",
      [
        "11.AUTO.1",
        "15.AUTO.1",
        "19.AUTO.1",
        "23.CONT.0",
        "43.cycle",
        "49.cycle",
        "61.cycle",
      ],
    ],
    ["six-regression", ["5035.AUTO.0"]],
    [
      "bt01",
      [
        "7.AUTO.0",
        "34.AUTO.0",
        "29.AUTO.0",
        "33.AUTO.0",
        "33.AUTO.1",
        "35.AUTO.1",
      ],
    ],
    [
      "routes",
      [
        "4008.CONT.0",
        "4008.AUTO.1",
        "4076.AUTO.0",
        "5002.CONT.0",
        "5002.AUTO.1",
        "5005.AUTO.2",
        "7002.AUTO.1",
        "5009.AUTO.1",
        "2009.AUTO.0",
        "2009.AUTO.1",
      ],
    ],
  ].flatMap(([suite, ids]) => ids.map((id) => [id, suite])),
);
const unit = [],
  plain = [],
  counts = new Map(),
  ids = new Set();
const pool = Object.values(cards).filter((c) => c.playable);
for (const c of pool) {
  const label = serial(c.key) + " " + c.name;
  if (!c.skills.length) plain.push("- " + label);
  c.skills.forEach((skill, index) => {
    const ref = serial(c.key) + "#" + (index + 1);
    assert(!ids.has(ref));
    ids.add(ref);
    for (const key of ["text", "timing", "id"])
      assert(skill[key], ref + " missing " + key);
    const test =
      c.trigger && skill.id.includes(".TRIG.")
        ? "coverage"
        : links.get(skill.id);
    const status = skill.offNationOnly
      ? "Inapplicable in legal decks"
      : test
        ? "Focused assertions"
        : "Partial · metadata";
    counts.set(status, (counts.get(status) ?? 0) + 1);
    const evidence = test ? "[" + test + "](../src/" + test + ".test.ts)" : "—";
    unit.push(
      [
        ref,
        c.name,
        skill.id,
        (skill.zone || "—") + " · " + skill.timing,
        skill.text.replaceAll("\n", "<br>").replaceAll("|", "\\|"),
        status,
        evidence,
      ].join(" | "),
    );
  });
}
for (const id of links.keys())
  assert(
    pool.some((c) => c.skills.some((s) => s.id === id)),
    "Stale evidence link " + id,
  );
const summary =
  pool.length +
  " cards · " +
  unit.length +
  " skill entries · " +
  plain.length +
  " plain units. " +
  [...counts].map(([s, n]) => s + " " + n).join(", ");
console.log(summary);
writeFileSync(
  "plans/interaction-matrix.md",
  [
    "# Legacy Prem skill inventory",
    "",
    summary,
    "",
    "Baseline CARD-VERIFICATION recorded two interaction observations across 476 practice positions. After this change the six deck routes have separate deterministic tests. This table maps focused tests conservatively. Partial means a metadata check only in this audit, even where other tests may exist. Focused assertions cover the cited cases only. An inaccessible mixed-nation condition stays in the catalog. A marker never certifies every ruling or branch.",
    "",
    "Regenerate with `node --import tsx plans/audit.mjs` and run the linked suites separately.",
    "",
    "Print / index | Name | Skill | Zone and timing | Clause | Evidence level | Suite",
    "---|---|---|---|---|---|---",
    ...unit,
    "",
    "## Plain units",
    "",
    ...plain,
    "",
  ].join("\n"),
);
