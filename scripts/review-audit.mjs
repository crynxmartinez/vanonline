// Local-only reconciliation. Input is never written to a tracked path.
// Run with Node and Python/openpyxl. The optional argument selects a later review.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "vite";

const base = "qa-temp/nine/cards";
const filename =
  process.argv[2] ??
  "outputs/01a0807e-e9c2-7060-9f89-ee39aabe40c2/VanOnline-Skills-Round-2.xlsx";
const extract = String.raw`
import json,hashlib,openpyxl,sys
from pathlib import Path
file=Path(sys.argv[1])
sheet=openpyxl.load_workbook(file, read_only=False, data_only=True)["Review"]
rows=[{"B":r[1],"name":r[2],"F":r[5],"G":r[6],"H":r[7],"N":r[13],"S":r[18]} for r in sheet.values if r[6] in ("Pending","Approve")]
print(json.dumps({"sha256":hashlib.sha256(file.read_bytes()).hexdigest(),"rows":rows}))
`;
const { sha256, rows } = JSON.parse(
  execFileSync("python", ["-c", extract, filename], {
    encoding: "utf8",
    maxBuffer: 8_000_000,
  }),
);
const lookup = new Map(rows.map((row) => [row.B, row]));
if (lookup.size !== 476 || rows.length !== 476)
  throw Error("Check duplicate or missing print IDs.");
await mkdir(base, { recursive: true });
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const changed = new Map(
  Object.entries({
    1: "Second skill offers two searches sharing one limit.",
    2: "The two placement zones share a cost choice. Live Critical added.",
    3: "Starter draw added. Scout limited by physical copy.",
    4: "ACT Vent and separate paid Stand after hit.",
    5: "Persona-only ACT. Optional named refund and Ally attack match.",
    6: "Manual Essence, inspect, draw and Power replace old abilities.",
    7: "Power for bottom choice and optional Soul call.",
    8: "Grade 2 and paid grade 3 drive results replace old checks.",
    9: "Main Power and two on-hit cost tiers.",
    10: "Field-wide Blade grant, extra Critical remains conditional.",
    12: "Only activating Llew pays. Ridden Blade gets +3,000.",
    13: "Main Power, staged retirement, five-damage extension.",
    14: "Ally to Soul and draw replaces ride.",
    16: "Starter draw added.",
    17: "End of battle draw with discard on eligible miss.",
    18: "Distinct names for Power and shield, private top two on ride.",
    20: "Placement gain replaces lone penalty.",
    21: "Boosted Ally gains Power for the battle.",
    22: "Same-column rear retirement on placement.",
    23: "Extra Power on rear attack.",
    24: "Additional Ally to Soul and draw.",
    25: "Separate Persona and Ally draw rates.",
    26: "Inspect bonus once per copy.",
    27: "Starter draw added.",
  }),
);
try {
  const { cards, serial } = await server.ssrLoadModule("/src/cards.ts");
  const output = [],
    conflicts = [],
    skills = [];
  const matrix = ["print_id,decision,disposition,skill_ids"];
  for (const c of Object.values(cards)) {
    const id = serial(c.key),
      row = lookup.get(id);
    if (!row) throw Error("Missing " + id);
    const approved = row.G === "Approve",
      delta = changed.get(String(c.key));
    const disposition = !approved ? "Pending" : delta ? "Updated" : "Unchanged";
    if (approved !== c.key <= 27 || row.name !== c.name || row.H)
      conflicts.push(id + " · decision, name or notes changed");
    if (approved) {
      const wording = row.F.split(/\r?\n/).map((line) =>
        line.replace(/^\[[^\]]+\](?:\([^)]+\)(?: \[1\/Turn\])?:)? /, ""),
      );
      if (
        JSON.stringify(wording) !== JSON.stringify(c.skills.map((s) => s.text))
      )
        conflicts.push(id + " · approved wording differs");
    }
    const report = c.skills.map((s) => ({
      id: s.id,
      zone: s.zone,
      timing: s.timing,
      when: s.when,
      cost: s.cost,
      target: s.target,
      duration: s.duration,
      limit: s.limit,
      text: s.text,
    }));
    for (const skill of report)
      skills.push({ disposition, ...skill, print: id });
    output.push({
      ...row,
      disposition,
      delta: approved
        ? (delta ?? "Unchanged Sentinel")
        : "Retain existing skills",
      previous: approved ? c.legacySkills : report,
      skills: report,
      evidence: approved
        ? "src/review.test.ts, src/bt01.test.ts, src/skill-ui.test.ts"
        : "card-verification.mjs · per-print smoke only",
    });
    matrix.push(
      [
        id,
        row.G,
        disposition,
        report.map((s) => s.id).join(" ") || "No skills",
      ].join(","),
    );
  }
  await writeFile(
    base + "/decisions.json",
    JSON.stringify({ sha256, conflicts, prints: output }, null, 2) + "\n",
  );
  await writeFile(base + "/dispositions.csv", matrix.join("\n") + "\n");
  console.log({
    sha256,
    prints: output.length,
    skills: skills.length,
    approved: output.filter((c) => c.G === "Approve").length,
    conflicts,
  });
  if (conflicts.length) process.exitCode = 1;
} finally {
  await server.close();
}
