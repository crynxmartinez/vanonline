import { cards } from "./cards";
import { applyRecorded } from "./game";
import { publicEvents } from "./events";
import { effectDraws } from "./effect-draw";
import { reconstruct, type Run, type Data } from "./records";
import { versionOf } from "./deck-version";
import { escapeText as esc } from "./visuals";

export function report(r: Run) {
  let s = reconstruct(r, 0),
    guards = 0,
    flip = 0,
    vent = 0,
    draws = 0,
    damage = 0,
    strike = 0,
    jump = 0;
  const skills = new Map<string, number>(),
    hits = new Map<string, number>();
  const turns = new Map<number, number>();
  for (const [i, e] of r.events.entries()) {
    const after = applyRecorded(s, e.move);
    if (!turns.has(s.turn)) turns.set(s.turn, i);
    if (e.move.kind === "strike") strike = i;
    if ((after.battles?.length ?? 0) > (s.battles?.length ?? 0)) jump = strike;
    const p = s.players[0],
      q = after.players[0];
    flip += q.damage.filter(
      (x) => !x.up && p.damage.some((c) => x.id === c.id && c.up),
    ).length;
    vent += p.soul.filter((x) => q.drop.some((c) => x.id === c.id)).length;
    draws += effectDraws(q);
    if (
      s.phase === "damage" &&
      s.check &&
      after.players[1].damage.some((x) => x.id === s.check?.id)
    )
      damage++;
    for (const ev of publicEvents(s, after, e.move)) {
      if (ev.seat !== 0) continue;
      if (ev.kind === "guard" && ev.key) guards++;
      if (ev.kind === "skill") {
        const label = ev.key ? cards[ev.key].name : "Unattributed";
        skills.set(label, 1 + (skills.get(label) ?? 0));
      }
    }
    s = after;
  }
  const battles = s.battles ?? [],
    last = battles.at(-1),
    wonAttack = (v: (typeof battles)[number]) =>
      v.outcome === "Hit" || v.outcome === "Ally retired";
  const own = battles.filter((v) => !v.seat),
    successful = own.filter(wonAttack);
  for (const v of successful)
    hits.set(v.attacker, 1 + (hits.get(v.attacker) ?? 0));
  return {
    successful: successful.length,
    failed: own.length - successful.length,
    prevented: battles.filter((v) => v.seat && !wonAttack(v)).length,
    damage,
    guards,
    flip,
    vent,
    draws,
    skills,
    turns,
    last,
    jump,
    standout: [...hits].sort((a, b) => b[1] - a[1])[0],
  };
}

export function performanceRows(data: Data, key: string) {
  const seen = new Set<string>();
  const own = data.history
    .filter(
      (r) =>
        r.result &&
        !r.test &&
        !r.imported &&
        r.campaign === undefined &&
        versionOf(r.setup.lists[0], r.setup) === key &&
        !seen.has(r.setup.id) &&
        seen.add(r.setup.id),
    )
    .map((r) => ({ ...r.result!, boss: r.setup.lists[1].ride[3] }));
  seen.clear();
  const online = (data.onlineResults ?? [])
    .filter((r) => r.deckVersion === key && !seen.has(r.id) && seen.add(r.id))
    .map((r) => ({ ...r, boss: r.rivalPersona }));
  return [own, online].map((row, i) => {
    row.sort((a, b) => b.finished - a.finished);
    const matchups = new Map<string, [number, number]>();
    for (const m of row) {
      const label = (m.boss && cards[m.boss]?.name) || "Unknown",
        counts = matchups.get(label) ?? [0, 0];
      counts[m.won ? 0 : 1]++;
      matchups.set(label, counts);
    }
    const wins = row.filter((m) => m.won).length;
    return (
      (i ? "PvP · last public Persona" : "VS AI · opposing Ride G3") +
      " · " +
      wins +
      "W " +
      (row.length - wins) +
      "L (n=" +
      row.length +
      ")" +
      (row.length
        ? " · Last " +
          Math.min(row.length, 5) +
          " → " +
          row
            .slice(0, 5)
            .reverse()
            .map((m) => (m.won ? "W" : "L"))
            .join(" ") +
          " · " +
          [...matchups].map(([k, v]) => k + " " + v[0] + "–" + v[1]).join(", ")
        : "")
    );
  });
}
export function matchReport(
  data: Data,
  r: Run,
  btn: (id: string, text: string) => string,
) {
  try {
    const x = report(r),
      last = x.last;
    return `<div class="bossLab"><p>${esc(r.setup.lists[0].name)} · ${esc(r.result?.reason ?? "Unfinished")}</p>
 <p>${x.successful} attacks through · ${x.failed} stopped · ${x.damage} damage checks collected by rival</p>
 <p>${x.prevented} attacks prevented · ${x.guards} guardian cards · Flip ${x.flip} · Vent ${x.vent} · ${r.setup.eligibilitySet ? x.draws : "—"} effect draws</p>
 <p>Skill activations · ${[...x.skills].map(([k, n]) => esc(k) + " ×" + n).join(" · ") || "None recorded"}</p>
 ${x.standout ? "<p>Standout · " + esc(x.standout[0]) + " led with " + x.standout[1] + " successful attacks</p>" : ""}
 ${last ? `<p>${r.result?.reason === "Six damage." && last.outcome === "Hit" ? "Deciding battle" : "Last resolved battle"} · T${last.turn} · ${esc(last.attacker)} ${last.attack}K vs ${last.defense}K · ${last.outcome}</p>${btn("jumpBattle:" + x.jump, "Watch battle")}` : ""}
 <details><summary>Replay from turn</summary>${[...x.turns].map(([turn, i]) => btn("jumpBattle:" + i, "T" + turn)).join("")}</details>
 <details><summary>How to read these numbers</summary><p>Local player only. Hits include Ally retirements. Prevented counts stopped opposing attacks including misses. Damage counts collected checks before healing. Flip counts face-down changes and Vent counts Soul to Drop. Effect draws exclude normal draws and searches. Partial coverage for legacy draws, simultaneous transfers and skills without public cues.</p></details>
 <h4>Exact version · recorded games</h4>${performanceRows(
   data,
   versionOf(r.setup.lists[0], r.setup),
 )
   .map((t) => "<p>" + esc(t) + "</p>")
   .join("")}
 ${btn("editPlayed", "Edit a copy")}</div>`;
  } catch {
    return "<p>Detailed analysis unavailable for this replay.</p>";
  }
}
