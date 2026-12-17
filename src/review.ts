import { beginRun, record, opponents, type Run } from "./records";
import { checkDeck, type Deck } from "./workshop";
import { newMatch } from "./session";
import { actor, apply, legal, type State } from "./game";
import { rules } from "./legacy";
import {versionOf} from "./deck-version";
import { teams } from "./cards";

export function canTakeOver(s: State) {
  return (
    s.phase !== "over" &&
    actor(s) === 0 &&
    legal(s).some((m) => m.kind !== "reveal" && m.kind !== "collect")
  );
}
export function branchAt(source: Run, frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame > source.events.length)
    throw Error("Invalid replay point");
  const r = structuredClone(source);
  r.setup.id = crypto.randomUUID();
  r.test = true;
  delete r.campaign;
  delete r.result;
  delete r.selection;
  r.guards = [];
  r.redraw = [];
  r.events = r.events.slice(0, frame);
  r.elapsed = 0;
  while (
    r.events.at(-1)?.seat === 0 &&
    ["sentinel", "blitz", "guard", "intercept", "gGuard"].includes(
      r.events.at(-1)!.move.kind,
    )
  )
    r.guards.unshift(r.events.pop()!.move);
  return r;
}
function snapshot(d: Deck) {
  const { nation, team, ride, units, g } = d;
  return { nation, team, ride, units, g };
}
export function exportReplay(r: Run) {
  if (!r.result) throw Error("Finish the match before exporting");
  return JSON.stringify({
    schema: 1,
    format: rules.version,
    version: r.version,
    seed: r.setup.seed,
    timing: r.setup.timing ?? 1,
    roundTwo: r.setup.roundTwo === true,
    eligibilitySet: r.setup.eligibilitySet === true,
    chainSet: r.setup.chainSet === true && r.setup.supportSet === true && r.setup.personaSet === true && r.setup.approvedSet === true && r.setup.roundTwo === true,
    supportSet: r.setup.supportSet === true && r.setup.personaSet === true && r.setup.approvedSet === true && r.setup.roundTwo === true,
    personaSet: r.setup.personaSet === true && r.setup.approvedSet === true && r.setup.roundTwo === true,
    approvedSet: r.setup.approvedSet === true && r.setup.roundTwo === true,
    lists: r.setup.lists.map(snapshot),
    level: r.level,
    difficulty: r.difficulty,
    anchor: r.anchor,
    events: r.events.map((e) => [e.move, e.at]),
    surrender: r.result.reason === "Surrender",
  });
}
export function importReplay(raw: string) {
  if (raw.length > 1000000) throw Error("Replay is too large");
  const v = JSON.parse(raw);
  if (
    v?.schema !== 1 ||
    v.format !== rules.version ||
    ![1, 2].includes(v.timing)
  )
    throw Error("Incompatible replay format. Use Legacy Prem 1.5.");
  if (
    (v.eligibilitySet !== undefined && typeof v.eligibilitySet !== "boolean") ||
    (v.chainSet !== undefined && typeof v.chainSet !== "boolean") ||
    (v.supportSet !== undefined && typeof v.supportSet !== "boolean") ||
    (v.personaSet !== undefined && typeof v.personaSet !== "boolean") ||
    (v.approvedSet !== undefined && typeof v.approvedSet !== "boolean") ||
    (v.roundTwo !== undefined && typeof v.roundTwo !== "boolean") ||
    !Number.isInteger(v.level) ||
    !opponents[v.level] ||
    !Number.isInteger(v.seed) ||
    v.seed < 0 ||
    v.seed > 4294967295 ||
    !Array.isArray(v.lists) ||
    v.lists.length !== 2 ||
    !Array.isArray(v.events) ||
    v.events.length > 2400
  )
    throw Error("Invalid replay header");
  const [a, b] = v.lists.map((d: Deck, i: number) => {
    if (
      !teams.includes(d.team) ||
      typeof d.nation !== "string" ||
      !Array.isArray(d.units) ||
      d.units.length > 50 ||
      !d.units.every(
        (x) =>
          Array.isArray(x) &&
          x.length === 2 &&
          x.every(Number.isInteger) &&
          x[1] > 0 &&
          x[1] <= 4,
      ) ||
      !Array.isArray(d.ride) ||
      d.ride.length !== 4 ||
      !d.ride.every(Number.isInteger) ||
      !Array.isArray(d.g) ||
      d.g.length > 16 ||
      !d.g.every(Number.isInteger)
    )
      throw Error("Invalid deck");
    const list = {
      ...snapshot(d),
      id: "local-import-" + i,
      name: "Imported " + (i + 1),
    };
    checkDeck(list);
    return list;
  });
  const r = beginRun(a, b, v.level, v.seed, { name: "Player", art: 1 });
  if (r.version !== v.version)
    throw Error("Incompatible replay engine version");
  if (v.timing === 1) delete r.setup.timing;
  if (!v.roundTwo) delete r.setup.roundTwo;
  if (!v.roundTwo || !v.approvedSet) delete r.setup.approvedSet;
  if(!r.setup.approvedSet || !v.personaSet)delete r.setup.personaSet;
  if(!r.setup.personaSet || !v.supportSet)delete r.setup.supportSet;
  if(!r.setup.supportSet || !v.chainSet)delete r.setup.chainSet;
  if(!r.setup.chainSet || !v.eligibilitySet)delete r.setup.eligibilitySet;
  r.imported = true;
  if ([0, 1, 2, 3].includes(v.difficulty)) r.difficulty = v.difficulty;
  if (Number.isInteger(v.anchor) && b.ride.includes(v.anchor))
    r.anchor = v.anchor;
  let s = newMatch(r.setup).state;
  for (const [m, t] of v.events) {
    if (
      !Number.isSafeInteger(t) ||
      t < r.elapsed ||
      t > 1e10 ||
      s.phase === "over" ||
      (m?.kind === "redraw" && Object.keys(m).sort().join() !== "ids,kind")
    )
      throw Error("Invalid event stream");
    r.elapsed = t;
    const next = apply(s, m);
    record(r, s, m);
    s = next;
  }
  if (s.phase !== "over" && v.surrender !== true)
    throw Error("Unfinished replay");
  r.result = {
    won: s.winner === 0,
    damage: s.players[0].damage.length,
    reason: s.reason || "Surrender",
    turn: s.turn,
    finished: Date.now(),
  };
  return r;
}

export function statistics(history: Run[], by: string) {
  const rows = new Map<string, { wins: number; total: number }>();
  const seen=new Set<string>(), labels=new Map<string,string>();
  for (const r of history) {
    if (r.test || r.imported || r.campaign !== undefined || !r.result) continue;
    const d = r.setup.lists[0],
      first = r.events[0]?.move;
    let hash = 0;
    if(seen.has(r.setup.id))continue;
    seen.add(r.setup.id);
    const version=versionOf(d,r.setup);
    for (const c of version)
      hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
    const label =
      by === "Opponent"
        ? opponents[r.level].name + " · " + r.setup.lists[1].name
        : by === "Nation"
          ? d.nation
          : by === "Date"
            ? new Date(r.result.finished).toLocaleDateString()
            : by === "Starting position"
              ? first?.kind === "first"
                ? first.seat
                  ? "Second"
                  : "First"
                : "Undecided"
              : d.name + " · " + hash.toString(36);
    const key=by==="Deck revision"?version:label;
    if(!labels.has(key))labels.set(key,label);
    const row = rows.get(key) ?? { wins: 0, total: 0 };
    row.total++;
    if (r.result.won) row.wins++;
    rows.set(key, row);
  }
  return [...rows].map(([key,row])=>[labels.get(key)!,row] as const);
}
export function moment(r: Run, i: number) {
  const e = r.events[i];
  if (!e) return "";
  const m = e.move;
  const a =
    m.kind === "strike"
      ? ["Left", "Persona", "Right"][m.from] +
        " attacks " +
        ["left", "Persona", "right"][m.to] +
        (m.boost ? " with boost" : "")
      : m.kind === "skill"
        ? m.effect
        : m.kind === "pick"
          ? "Resolve choice"
          : m.kind === "reveal"
            ? e.phase + " check"
            : m.kind === "handRide"
              ? "Ride from hand"
              : m.kind;
  return (
    "T" +
    (e.turn ?? "–") +
    " · " +
    (e.seat ? opponents[r.level].name : "You") +
    " · " +
    a
  );
}
