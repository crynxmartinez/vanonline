import { verify } from "./card-verification.mjs";
import { writeFile } from "node:fs/promises";
import { createServer } from "vite";
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
try {
  const { cards } = await server.ssrLoadModule("/src/cards.ts");
  const { nation: nationOf, code } =
    await server.ssrLoadModule("/src/workshop.ts");
  const rows = [
    "# BT01 evidence · Legacy Prem 1.5",
    "",
    "See [the verification matrix](CARD-VERIFICATION.md) for all 476 cards.",
    "",
    "Each of the 80 base IDs appears once. Power and shield are in thousands. Grade 3 uses the house base on every circle. The nation column describes compatibility before deck counts, restrictions or readiness.",
    "",
    "**Sources.** [Base index](../src/index-set.ts), [local abilities](../src/cards.ts), [additional base stats](../src/training.ts), [house rules](RULES.md) and [scope of the English restriction check](MECHANICS-RESULTS.md). Local test coverage does not establish printed errata or tournament eligibility.",
    "",
    "**Evidence.** [Base coverage](../src/coverage.test.ts) checks stats, call legality and skill IDs for all 80 entries. [BT01 resolution tests](../src/bt01.test.ts) exercise the new abilities and verify which 15 units have no special ability. [Starter tests](../src/audit.test.ts) check the original deck interactions. Regenerate with `npm run coverage:cards`.",
    "",
    "**Scope.** See the [BT01 review](BT01-AUDIT.md) for card changes, sources and Legacy Prem exceptions.",
  ];
  for (const [title, entries] of [
    [
      "Starters",
      Object.values(cards).filter((c) => c.key <= 80 && !c.practice),
    ],
    [
      "Local adaptations",
      Object.values(cards).filter((c) => c.key <= 80 && c.practice),
    ],
  ]) {
    rows.push(
      "",
      "## " + title + " (" + entries.length + ")",
      "",
      "| ID | Name | Nation · Clan | Grade / power / shield | Skills and timing | Status · source | Evidence |",
      "|---|---|---|---|---|---|---|",
    );
    for (const c of entries) {
      const nation = nationOf(c.clan);
      const text =
        c.skills
          .map(
            (a) =>
              a.id +
              " · " +
              a.zone +
              " · " +
              a.when +
              " — " +
              a.text.replaceAll("\n", "<br>"),
          )
          .join("<br>") || "No printed ability";
      const status = c.practice
        ? "Local adaptation · training + cards"
        : "Adapted · cards";
      const evidence = [
        "coverage",
        ...(!c.skills.length ||
        [
          6, 7, 8, 11, 12, 15, 17, 18, 19, 20, 25, 27, 28, 29, 31, 32, 33, 34,
          35, 36, 37, 39, 55, 59, 62, 68, 69, 70, 71, 72, 73, 74, 76, 78, 79,
        ].includes(c.key)
          ? ["BT01"]
          : []),
        ...([1, 3, 11, 15, 16].includes(c.key) ? ["match"] : []),
        ...([2, 4, 5, 9, 10, 12, 13, 14, 41].includes(c.key) ? ["audit"] : []),
        ...(c.trigger ? ["game"] : []),
      ].join(", ");
      rows.push(
        "| " +
          [
            code(c.key),
            c.name,
            nation + " · " + c.clan,
            c.grade + " / " + c.power + " / " + c.guard,
            text,
            status,
            evidence,
          ].join(" | ") +
          " |",
      );
    }
  }
  await verify(server);
  await writeFile("docs/COVERAGE.md", rows.join("\n") + "\n", "utf8");
} finally {
  await server.close();
}
