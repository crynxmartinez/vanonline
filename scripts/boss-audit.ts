// From vanonline, run node --import tsx scripts/boss-audit.ts
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { approvedRows, personaRows, priorRows, supportRows } from "../src/approved-data";
import { cards, rules, serial, skillsFor, skillUsageKey } from "../src/cards";
import { apply, legal, power, ready, start, type Move, type State } from "../src/game";
import { akaneTarget, hasTag } from "../src/eligibility";
import { policy } from "../src/ai";
import { rideLines } from "../src/ride-lines";

const out = "qa-temp/2026-12-18-boss";
const seed = 112;
const prints = Object.values(cards);
type Print = (typeof prints)[number];
type Skill = Print["skills"][number];
const failures: string[] = [];
const stale: string[] = [];
const unresolved: string[] = [];
const catalog = [
  { version: "approvedSet", data: priorRows },
  { version: "personaSet", data: personaRows },
  { version: "supportSet", data: supportRows },
  { version: "chainSet", data: approvedRows },
];
const hash = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
const distinct = <T>(rows: T[]) => [...new Set(rows)];
const split = (text: string) => text.split(/\r?\n(?=\[)/);

// Parse the approved lines independently of workbookSkills, retaining bullets,
// printed slash zones and the distinction between a name and a copy limit.
function parse(line: string) {
  const trigger = line.match(/^\[(\w+) Trigger\]\s*(.+)$/s);
  if (trigger) return { timing: "TRIG", circle: "Check", trigger: trigger[1], text: trigger[2], limit: "none" };
  const head = line.match(/^\[(ACT|AUTO|CONT)\]\(([^)]+)\)\s*(\[1\/turn(?: by name)?\])?:\s*(.+)$/is);
  if (!head) throw Error("Unrecognized approved header: " + line);
  return {
    timing: head[1].toUpperCase(), circle: head[2], trigger: undefined,
    text: head[4].replace(/^1\/turn:\s*/i, ""),
    limit: /1\/turn by name/i.test(line) ? "name-turn" : /1\/turn/i.test(line) ? "copy-turn" : "none",
  };
}
const zones: Record<string, string> = {
  P: "Persona", A: "Ally", G: "Guardian", "P/A": "Field", "P/A/G": "Field", "A/G": "Ally",
};
function compare(c: Print, version: string, line: string, a?: Skill) {
  const p = parse(line);
  const differences: string[] = [];
  if (!a) differences.push("missing skill");
  else {
    if (p.text !== a.text) differences.push("wording");
    if (p.timing !== a.timing || (p.trigger && p.trigger !== c.trigger)) differences.push("timing or trigger");
    if ((zones[p.circle] ?? p.circle) !== a.zone ||
        ("printedZone" in a && a.printedZone && p.circle !== a.printedZone)) differences.push("circle");
    const limit = "byName" in a && a.byName ? "name-turn" : a.limit;
    if (p.limit !== limit) differences.push("limit");
  }
  if (differences.length) failures.push([serial(c.key), version, a?.id, ...differences].join(" / "));
  return { ...p, differences };
}
function generations(c: Print) {
  return catalog.map(({ data, version }, i) => {
    const row = data[c.key];
    if (!row || row.print !== serial(c.key) || row.name !== c.name)
      failures.push(serial(c.key) + " / " + version + " / missing or mismatched print");
    const lines = row ? split(row.text) : [];
    const skills = skillsFor(c, true, true, i >= 1, i >= 2, i >= 3);
    if (lines.length !== skills.length) failures.push(serial(c.key) + " / " + version + " / skill count");
    const checks = lines.map((line, j) => compare(c, version, line, skills[j]));
    return { version, approved: lines, selected: skills.map(s => s.id), checks };
  });
}

// Synthetic positions isolate the engine from storage and real match records.
// Both players use the current generation. No legal-deck inference is intended.
function board() {
  const s = start("Royal Paladin", seed, 0);
  s.phase = "main";
  s.turn = 7;
  for (const [side, p] of s.players.entries()) {
    p.roundTwo = p.approvedSet = p.personaSet = p.supportSet = p.chainSet = true;
    p.eligibilitySet = true;
    const pieces = (keys: number[], tag: string) => keys.map((key, i) => ({ key, id: tag + side + "-" + i }));
    p.field = pieces([42, 1, 41, 42, 42, 42], "field").map(c => ready(c));
    p.damage = pieces([42, 42, 42, 42, 42], "damage").map(c => ({ ...c, up: true }));
    p.soul = pieces([2, 3, 4, 14, 48, 24, 42, 42], "soul");
  }
  return s;
}
const source = (key: number) => ({ key, id: "sample" });
function step(s: State, move: Move) {
  const next = apply(s, move);
  if (!isDeepStrictEqual(next, apply(s, move))) throw Error("nondeterministic " + move.kind);
  return next;
}
function aiStep(s: State) {
  const move = policy(s, 1);
  step(s, move);
  return move.kind;
}
function placePrint(c: Print) {
  const s = board(), p = s.players[0];
  p.hand.push(source(c.key));
  const deploy = legal(s).find(m => m.kind === "deploy" && m.slot === 0 && m.id === "sample");
  if (!deploy) throw Error("missing deploy");
  const after = step(s, deploy);
  const queue = after.steps.flatMap(t => t.kind === "priority" ? t.options : [t])
    .filter(t => t.kind === "effect" && t.key === c.key).map(t => t.kind === "effect" ? t.mode : t.kind);
  return { action: deploy.kind, queue, aiNextMove: aiStep(after) };
}
function trigger(c: Print) {
  const s = board(), p = s.players[0];
  s.phase = "drive";
  s.check = source(c.key);
  s.attack = { from: 1, to: 1, boost: false, damage: 0, blocked: true, guards: [], shield: 0, drive: 1 };
  p.field[0]!.rest = true;
  const power = step(s, { kind: "power", slot: 1 });
  const unit = power.players[0].field[1]!;
  if (unit.bonus !== rules.trigger) throw Error("trigger power mismatch");
  const kind = c.trigger === "Draw" ? "drawTrigger" : c.trigger?.toLowerCase();
  const move = legal(power).find(m => m.kind === kind);
  if (!move) throw Error("missing trigger choice " + kind);
  const resolved = step(power, move);
  const result = resolved.players[0];
  // Resolving the second effect also collects the drive card into hand.
  const drawn = result.hand.filter(card => card.id !== "sample" && !p.hand.some(h => h.id === card.id));
  if (!result.hand.some(card => card.id === "sample") ||
      move.kind === "heal" && result.damage.length !== p.damage.length - 1 ||
      move.kind === "drawTrigger" && (drawn.length !== 1 || drawn[0].id !== p.deck.at(-1)!.id) ||
      move.kind === "critical" && result.field[move.slot]!.critical !== p.field[move.slot]!.critical + 1 ||
      move.kind === "stand" && (result.field[move.slot]!.rest || !result.field[move.slot]!.noDrive))
    throw Error("trigger secondary mismatch");
  const ended = step(resolved, { kind: "end" });
  const after = ended.players[0].field;
  if (ended.turn !== s.turn + 1 || after[1]!.bonus || after[1]!.effects?.length ||
      after.some(u => u && (u.critical !== 1 || u.noDrive)))
    throw Error("trigger modifiers survived turn end");
  return { evidence: "drive Power and secondary result", action: move.kind, aiNextMove: aiStep(s), cleanupTest: "turn reset" };
}

function guard(c: Print) {
  const s = board(), p = s.players[1];
  s.phase = "guard";
  s.attack = { from: 1, to: 1, boost: false, damage: 0, blocked: false, guards: [], shield: 0, drive: 1 };
  const boss = prints.find(x => x.grade === 3 && x.nation === c.nation)!;
  p.field[1] = ready({ key: boss.key, id: "target" });
  p.hand = [source(c.key)];
  if (legal(s).some(m => m.kind === "sentinel")) throw Error("guard without discard");
  p.hand.push({ key: boss.key, id: "payment" });
  const move = { kind: "sentinel", id: "sample", discard: "payment" } as const;
  const result = step(s, move);
  if (!result.attack?.blocked || !result.players[1].drop.some(x => x.id === move.discard) ||
      result.players[1].hand.length || !result.attack.guards.some(x => x.id === move.id))
    throw Error("Perfect Guard cost or result");
  return { evidence: "Perfect Guard payment and refusal", action: move.kind, aiNextMove: aiStep(s) };
}

function continuous(c: Print, a: Skill) {
  const link = a.text.match(/^If you have “([^”]+)” (in your Soul|as an Ally), this unit gets Power \+(\d+),000\.$/);
  if (!link) return;
  const matches = prints.filter(card => card.name === link[1]);
  if (!matches.length) throw Error("missing named partner " + link[1]);
  const slot = a.zone === "Ally" ? 0 : 1;
  const s = board(), p = s.players[0];
  p.field[slot] = ready(source(c.key));
  p.soul = [];
  const base = power(s, 0, slot);
  for (const card of matches) {
    const piece = { key: card.key, id: "partner" };
    if (link[2] === "in your Soul") p.soul.push(piece);
    else p.field[2] = ready(piece);
    if (power(s, 0, slot) - base !== Number(link[3])) throw Error("wrong bonus from " + serial(card.key));
    p.soul = [];
    p.field[2] = ready({ key: 41, id: "other" });
    if (power(s, 0, slot) !== base) throw Error("bonus survived removal");
  }
  return { evidence: "named Power on and off", action: matches.map(x => serial(x.key)), cleanupTest: "removed partner" };
}

function classification(c: Print) {
  const keter = c.nation === "Keter Sanctuary";
  const expected = [
    keter && c.race === "High Beast", keter && c.name === "Pongal",
    keter && ["Pongal", "Snogal", "Brugal"].includes(c.name),
    c.race === "Dinodragon" || c.name === "Archbird", c.race === "Demon", c.race === "Chimera",
  ];
  const actual = [
    akaneTarget(c, false), akaneTarget(c, true), akaneTarget(c, true, true),
    hasTag(c, "Dinosaur"), hasTag(c, "Demon"), hasTag(c, "Chimera"),
  ];
  if (!isDeepStrictEqual(expected, actual)) failures.push(serial(c.key) + " / eligibility tags");
  const [akane, pongal, garmore, dinosaur, demon, chimera] = actual;
  return { akane, pongal, garmore, dinosaur, demon, chimera };
}
function activate(c: Print, a: Skill) {
  const s = board(), p = s.players[0], card = source(c.key);
  const slot = a.zone === "Drop" ? -2 : a.zone === "Hand" ? -1 : a.zone === "Ally" ? 0 : 1;
  if (slot >= 0) p.field[slot] = ready(card);
  else (slot === -1 ? p.hand : p.drop).unshift(card);
  const action = legal(s).find(m => m.kind === "skill" && m.slot === slot && (slot >= 0 || m.target === 0));
  if (action?.kind !== "skill") return;
  const next = step(s, action);
  if (action.payment.some(i => !p.damage[i].up || next.players[0].damage[i].up))
    throw Error("selected Flip was not spent");
  const token = skillUsageKey(card, a);
  const marked = next.players[0].usedSkills?.includes(token) ?? false;
  if (c.skills.filter(x => x.timing === "ACT").length > 1 && !marked) return;
  return {
    evidence: "ACT first step only", action: action.effect, directFlip: action.payment.length,
    limitMarked: marked, pending: next.steps[0]?.kind, aiNextMove: aiStep(s),
  };
}

// Quoted archetypes can match a name fragment but are never promoted to an
// exact name or an eligible list. These checks only detect broken references.
const names = distinct(prints.map(c => c.name));
function references(text: string, id: string) {
  return distinct([...text.matchAll(/[“"]([^”"]+)[”"]/g)].map(m => m[1])).map(name => {
    const matches = names.filter(n => n.includes(name));
    if (!matches.length) stale.push(id + " / missing name or fragment / " + name);
    else if (!names.includes(name) && !/\b(?:card )?names?\b/i.test(text) &&
             !(id === "4012.ACT.2" && name === "Enigman"))
      unresolved.push(id + " / confirm whether quoted fragment denotes a family / " + name);
    return { name, exact: names.includes(name), matches };
  });
}
const retiredAdvice: [RegExp, number[], string][] = [
  [/Alfred.*Flip 3/i, [1], "Flip 2 regular or Flip 1 for Blade"],
  [/Gancelot from hand|Searches for this card from hand/i, [10], "discard on placement to call Blade"],
  [/Adds 4,000 Power when boosting this unit|Boosts Dark for an additional 4,000/i, [4047], "boost gives 5,000"],
  [/avoid losing 2,000 Power/i, [3006, 3018], "complete lines add bonuses"],
  [/each named card for Counter Flip all/i, [5], "Counter Flip 2"],
  [/After boosting a Blaster that hits/i, [5016], "boosted attack must hit a Persona"],
];
for (const path of ["src/lab.ts", "src/relationships.ts"].filter(path => existsSync(path))) {
  for (const [i, line] of readFileSync(path, "utf8").split(/\r?\n/).entries()) {
    for (const [pattern, keys, reason] of retiredAdvice)
      if (pattern.test(line)) stale.push(path + ":" + (i + 1) + " / " + keys.map(serial).join(", ") + " / " + reason);
  }
}

function probe<T>(id: string, run: () => T) {
  try { return run(); }
  catch (error) {
    failures.push(id + " / " + String(error));
    return undefined;
  }
}
const ids = new Set<string>();
function inspect(c: Print) {
  const print = serial(c.key);
  const history = generations(c);
  const current = history.at(-1)!;
  const placement = c.playable ? probe(print, () => placePrint(c)) : undefined;
  const skills = c.skills.map((a, i) => {
    const failureCount = failures.length;
    if (ids.has(a.id) || !a.id.startsWith(c.key + ".")) failures.push("Duplicate or invalid ID " + a.id);
    ids.add(a.id);
    const check = current.checks[i];
    const sentences = a.text.split(/(?<=[.!?])\s+|\s*•\s*/);
    const observed = probe(a.id, () => {
      if (a.timing === "TRIG") return trigger(c);
      if (a.timing === "ACT") return activate(c, a);
      if (a.timing === "CONT") return continuous(c, a);
      if (a.timing === "AUTO" && a.zone === "Guardian" && c.sentinel) return guard(c);
      if (a.timing === "AUTO" && placement?.queue.length &&
          /^When this unit is placed/.test(a.text) &&
          c.skills.filter(x => x.timing === "AUTO" && /^When this unit is placed/.test(x.text)).length === 1)
        return { evidence: "placement AUTO queued", action: placement.queue.join(", "), aiNextMove: placement.aiNextMove };
    });
    const status = !check || check.differences.length ? "metadata conflict" :
      failures.length > failureCount ? "failed probe or invalid ID" :
      observed ? observed.evidence : "text only";
    return {
      id: a.id, status, approved: current.approved[i], text: a.text, timing: a.timing,
      circle: check?.circle, zone: a.zone, limit: check?.limit, when: a.when,
      conditions: sentences.filter(s => /\b(if|when|while|during|unless|at the|as long as)\b/i.test(s)),
      costs: [...a.text.matchAll(/COST \[([^\]]+)\]/gi)].map(m => m[1]), engineCost: a.cost,
      otherResourceClauses: sentences.filter(s => /\b(Flip|Vent|Essence|discard)\b/i.test(s.replace(/COST \[[^\]]+\]/gi, ""))),
      optionalBranches: sentences.filter(s => /\b(may|or|instead|up to|choose one of the following)\b/i.test(s)),
      targetSummary: a.target,
      targetClauses: sentences.filter(s => /\b(choose|search|call|return|retire|put|stand|rest|ride|attack|attacked|gets?)\b/i.test(s)),
      references: references(a.text, a.id), duration: a.duration,
      cleanup: sentences.filter(s => /\b(until|at the end|next|for the rest|during|while)\b/i.test(s)),
      cleanupTest: observed && "cleanupTest" in observed ? observed.cleanupTest : "unverified",
      ai: observed && "aiNextMove" in observed ? observed.aiNextMove : "no skill-level sample",
      evidence: observed ?? null,
    };
  });
  return { print, key: c.key, name: c.name, playable: c.playable, race: c.race, clan: c.clan, nation: c.nation,
    classification: classification(c), history, placement, skills };
}

for (const { version, data } of catalog)
  for (const key of Object.keys(data)) if (!cards[+key]) failures.push(version + " / orphan print key " + key);
if (distinct(prints.map(c => serial(c.key))).length !== prints.length) failures.push("Duplicate print IDs");
for (const line of rideLines) line.forEach((key, grade) => {
  if (cards[key]?.grade !== grade || approvedRows[key]?.text === supportRows[key]?.text)
    failures.push("Missing or unchanged ride-chain revision " + key);
});
const rows = prints.map(inspect);
const skills = rows.flatMap(c => c.skills);
const stats = {
  rules: rules.version, seed, prints: rows.length, playable: rows.filter(c => c.playable).length,
  races: distinct(rows.map(c => c.race)).length, rideLines: rideLines.length, skills: skills.length,
  placements: rows.filter(c => c.placement).length,
  akane: rows.filter(c => c.classification.akane).length, chimeras: rows.filter(c => c.classification.chimera).length,
  coverage: Object.fromEntries(distinct(skills.map(s => s.status)).map(status =>
    [status, skills.filter(s => s.status === status).length])),
  failures: failures.length, stale: stale.length, unresolved: unresolved.length,
};
const sources = catalog.map(({ version, data }) => ({ version, sha256: hash(data) }));
mkdirSync(out, { recursive: true });
const save = (name: string, text: string) => writeFileSync(out + "/" + name, text + "\n", "utf8");
save("boss-audit.json", JSON.stringify({ stats, sources, failures, stale, unresolved, rows }, null, 2));
const list = (items: string[]) => items.length ? items.map(i => "- " + i).join("\n") : "None identified by these checks.";
save("boss-audit.md", [
  "# Card audit", "", "Run `node --import tsx scripts/boss-audit.ts` from vanonline. See [per-print and per-skill evidence](boss-audit.json).",
  "", "~~~json", JSON.stringify(stats, null, 2), "~~~", "",
  "Each generation checks local approved wording, timing, circle and limits against skillsFor. The sources are src/approved-data.ts, grade-three-data.ts, support-data.ts and ride-lines.ts. Approved data is shared with the engine. No independent workbook or external errata verification is implied.",
  "", "Synthetic seed 112 uses the current flags and five face-up damage. Placement and policy moves run twice from the same input. ACT evidence stops after initiation. AUTO queues are attributed only to a unique placement clause. Trigger checks observe Power, the secondary effect and turn reset after a blocked attack. Perfect Guard checks include a missing discard. Named Power checks insert and remove each matching partner. AI records a legal move in a sample position, without asserting strategy or skill selection.",
  "", "Conditions, targets, costs, choices and cleanup are excerpts and engine summaries. The full wording controls. Other payments, legal target sets, interactions, expiry, alternate branches and historical replay execution need focused tests. Text only means this run did not attribute an individual execution. Stale advice checks cover known phrases in lab.ts and relationships.ts and unresolved quoted names. Ruling flags look for apparent name fragments with unclear wording. Enigman Wave uses the existing Enigman family check in approved-middle.ts.",
  "", "## Audit failures", "", list(failures), "", "## Stale references", "", list(stale),
  "", "## Unresolved rulings", "", list(unresolved),
  "", "## Per-print observations", "", "| Print | Name | Skills and evidence |", "|---|---|---|",
  ...rows.map(c => "| " + c.print + " | " + c.name + " | " + c.skills.map(s => s.id + " " + s.status).join("<br>") + " |"),
].join("\n"));
console.log(stats, failures.slice(0, 12), stale);
if (failures.length || stale.length) process.exitCode = 1;
