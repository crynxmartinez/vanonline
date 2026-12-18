import {passCount} from "./guard-help";
import { info, type Card } from "./cards";
import { short, escapeText as esc, triggerIcon } from "./visuals";
import { guardianCards } from "./match";
import { actor, type Move, type Seat, type State } from "./game";
import {
  boostRestriction,
  compareBattle,
  previewBattle,
  unitLines,
  power,
  type PowerLine,
  type Resolution,
  type Strike,
  type Comparison,
} from "./battle";

type Focus = {
  from: number;
  to?: number;
  boost: boolean;
  preview: boolean;
  possible: boolean;
};
export function battleFocus(
  s: State,
  moves: Move[],
  selected: string,
  choices: Move[],
  pending?: Strike,
): Focus | undefined {
  if (s.attack)
    return {
      from: s.attack.from,
      to: s.attack.to,
      boost: s.attack.boost,
      preview: false,
      possible: false,
    };
  const options = choices.filter((m): m is Strike => m.kind === "strike");
  const m = pending ?? options.find((m) => m.boost) ?? options[0];
  if (m)
    return {
      from: m.from,
      to: m.to,
      boost: m.boost,
      preview: true,
      possible: !pending && m.boost,
    };
  const attack = moves.find(
    (m): m is Strike =>
      m.kind === "strike" && selected === "unit:" + s.active + ":" + m.from,
  );
  if (attack)
    return {
      from: attack.from,
      boost: moves.some(
        (m) => m.kind === "strike" && m.from === attack.from && m.boost,
      ),
      preview: true,
      possible: true,
    };
}
export function roleFor(f: Focus | undefined, own: boolean, i: number) {
  if (!f) return "";
  if (!own) return f.to === i ? "targeted" : "";
  if (f.from === i) return "attacking";
  return f.boost && f.from + 3 === i ? "boosting" : "";
}
export function roleTag(role: string, possible?: boolean) {
  const text =
    role === "attacking"
      ? "Attack"
      : role === "targeted"
        ? "Target"
        : role === "boosting"
          ? possible
            ? "Boost?"
            : "Boost"
          : "";
  return text ? '<b class="battleTag">' + text + "</b>" : "";
}
export function criticalBadge(total: number) {
  return total >= 2
    ? `<span class="critBadge" data-critical="${total}" aria-hidden="true">${triggerIcon("Critical")}${total}</span>`
    : "";
}
export const slotX = (i: number) => 675 + (i % 3) * 405;
export const slotY = (seat: Seat, i: number) =>
  seat ? (i < 3 ? 279 : 96) : i < 3 ? 543 : 721;

export function comparison(s: State, f?: Focus): Comparison | undefined {
  const last = s.battles?.at(-1);
  if (s.phase === "damage" && last?.turn === s.turn && last.seat === s.active)
    return last;
  if (s.attack) return compareBattle(s);
  if (f && f.to !== undefined)
    return previewBattle(s, {
      kind: "strike",
      from: f.from,
      to: f.to,
      boost: f.boost,
    });
  if (
    !f &&
    s.phase === "battle" &&
    last?.turn === s.turn &&
    last.seat === s.active
  )
    return last;
}
function assignableChecks(s: State) {
  const spent = s.check && (s.secondary || !info(s.check).trigger || info(s.check).trigger === "Front");
  return Math.max(0,(s.attack?.drive ?? 0) - (spent ? 1 : 0));
}
export function liveForecast(s: State, c: Comparison) {
  if (c.blocked) return "Perfect guard";
  if (c.attack === c.defense) return "Equal Power · Would hit";
  if (c.attack > c.defense) return "Would hit";
  // The current check counts in drive until collection, even after assignment.
  const available = assignableChecks(s);
  return available > 0 ? passCount(c.attack, c.defense, available)
    : ((c.defense - c.attack) * 1000).toLocaleString("en-US") + " short";
}
export function score(
  s: State,
  c: Comparison | undefined,
  f: Focus | undefined,
  draft: boolean,
) {
  if (!c) return "<span>G</span>";
  const resolved = "outcome" in c ? (c as Resolution) : undefined;
  const count = guardianCards(s).length;
  const editing = draft && s.phase === "guard";
  const label = resolved
    ? resolved.outcome
    : f?.preview
      ? c.attack >= c.defense
        ? "Would hit"
        : "Below target"
      : s.phase === "damage"
        ? "Hit"
        : liveForecast(s, c);
  const note =
    s.phase === "damage"
      ? s.attack!.damage + " damage left"
      : resolved
        ? resolved.stood
          ? "Stands again"
          : "Final · ★" + c.critical
        : f?.preview
          ? (f.boost ? "Boost" : "Solo") + " preview · ★" + c.critical
          : (editing ? "Draft · " : "") +
            "★" +
            c.critical +
            " · " +
            assignableChecks(s) +
            " drive";
  const total = (side: "attack" | "defense") => {
    const atk = side === "attack",
      name = atk ? c.attacker : c.target,
      val = c[side];
    const caption = atk ? "ATK" : "DEF";
    return `<button data-action="power:${side}" aria-label="${caption} ${esc(name)} ${val}K, inspect power"><b>${caption} ${val}K</b><small>${esc(name.split(", ").at(-1))}</small></button>`;
  };
  const live = s.attack && !resolved && s.phase !== "damage";
  const action = live
    ? "zone:Guardians"
    : resolved
      ? "zone:Fight log"
      : "power:attack";
  const shield = live
    ? `<button class="shieldTotal" data-action="zone:Guardians"><b>+${c.shield}K</b><small>${count} G · ${editing ? "Edit" : "View"}</small></button>`
    : "";
  return `<div class="battleScore ${resolved ? "settled" : live ? "guarding" : ""}" role="group" aria-label="Battle comparison">
    ${total("attack")}
    <button class="forecastText" data-action="${action}"><b aria-live="polite">${label}</b><small>${note}</small></button>
    ${total("defense")}${shield}
  </div>`;
}
const signed = (n: number) => (n > 0 ? "+" : "") + n + "K";
export function ledger(rows: PowerLine[], value: number) {
  return (
    '<div class="powerRows">' +
    rows
      .map(
        (r, i) =>
          "<div><div>" +
          (r.sourceId || r.unitId
            ? '<button class="sourceLink" data-action="source:' +
              esc(r.sourceId ?? r.unitId) +
              '">' +
              esc(r.source) +
              " ↗</button>"
            : esc(r.source)) +
          "<small>" +
          esc(r.duration) +
          "</small></div><b>" +
          (i ? signed(r.amount) : r.amount + "K") +
          "</b></div>",
      )
      .join("") +
    "<div>Total <b>" +
    value +
    "K</b></div></div>"
  );
}
export function unitDetail(s: State, c: Card) {
  for (const seat of [0, 1] as const) {
    const i = s.players[seat].field.findIndex((u) => u?.id === c.id);
    if (i < 0) continue;
    const restriction =
      seat === s.active && i < 3 && s.attack?.from !== i
        ? boostRestriction(s, i)
        : "";
    const lines = unitLines(s, seat, i);
    const unit = s.players[seat].field[i]!;
    const limits = [restriction, unit.noDrive ? "No drive checks" : "",
      unit.approvedData?.personaOnly ? "Must target a Persona" : "",
      unit.rest ? "Rested" : ""].filter(Boolean);
    return (
      "<p>Power · " + lines[0].amount + "K base → " + power(s, seat, i) + "K now</p>" +
      ledger(lines, power(s, seat, i)) +
      (limits.length ? "<p>" + esc(limits.join(" · ")) + "</p>" : "")
    );
  }
  return "";
}
export function battleDetail(
  c: Comparison,
  side: "attack" | "defense",
  f?: Focus,
) {
  const isAttack = side === "attack",
    slot = isAttack ? f?.from : f?.to;
  const help = isAttack
    ? "Critical " + c.critical
    : c.blocked
      ? "Perfect guard overrides power"
      : "Shield included · " + c.shield + "K";
  return (
    '<button class="dismissPower" data-action="close" aria-label="Dismiss"></button><section role="dialog" aria-modal="true" aria-label="Power breakdown" class="breakdown ' +
    ((slot !== undefined && slot % 3 === 0) ||
    (f && f.from % 3 === 0 && f.to === 1) ||
    (f?.to === 0 && f.from === 1)
      ? "atRight"
      : "") +
    '"><header>' +
    (isAttack ? "Attack" : "Defense") +
    ' power<button data-action="close">Close</button></header>' +
    ledger(isAttack ? c.attackLines : c.defenseLines, c[side]) +
    "<small>" +
    help + (c.defense > c.attack && !c.blocked ? " · " + (c.defense - c.attack) + "K short" : "") +
    "</small></section>"
  );
}
export function resultDetail(b?: Resolution) {
  if (!b) return "";
  return (
    '<details class="battleRecord"><summary>' +
    esc(b.attacker) +
    " → " +
    esc(b.target) +
    "<br>" +
    b.outcome +
    " · " +
    b.attack +
    "K vs " +
    b.defense +
    "K · ★" +
    b.critical +
    (b.stood ? " · Stands again" : "") +
    "</summary>" +
    ledger(b.attackLines, b.attack) +
    ledger(b.defenseLines, b.defense) +
    "</details>"
  );
}

// Only a continuing physical unit can receive a power transition. Compare
// individual ledger entries so a previous grant cannot claim a later bonus.
export function powerChanges(before:State,s:State) {
  const changes = [];
  if (before.turn !== s.turn) return [];
  for (const seat of [0,1] as const) {
    const old = before.players[seat].field;
    for (const [slot,unit] of s.players[seat].field.entries()) {
      if (!unit) continue;
      const from = old.findIndex(u=>u?.id===unit.id);
      if (from<0) continue;
      const start=power(before,seat,from), end=power(s,seat,slot);
      if (end===start) continue;
      const left=unitLines(before,seat,from);
      const added=unitLines(s,seat,slot).filter(line=>{
        const i=left.findIndex(l=>l.source===line.source && l.duration===line.duration && l.amount===line.amount);
        if(i<0)return true;
        left.splice(i,1);
        return false;
      });
      if(!added.length && before.attack && !s.attack) continue;
      // Consecutive grants can settle within a single committed move. Keep
      // their individual deltas when the ledger accounts for the entire change.
      const lines=added.reduce((total,line)=>total+line.amount,0)===end-start ? added : [undefined];
      let value=start;
      for(const [order,line] of lines.entries()){
        const next=line ? value+line.amount : end;
        const label=line?.source.split(" · ")[0].split(", ").at(-1) || "Power change";
        changes.push({seat,slot,from,start:value,end:next,label,duration:line?.duration??"",
          group:[order,line?.sourceId??label,line?.duration].join("/")});
        value=next;
      }
    }
  }
  return changes;
}
export function changeLabels(before: State, s: State, skipPower=false) {
  const changes: { seat: Seat; slot: number; label: string }[] = [];
  for (const seat of [0, 1] as const) {
    const p = s.players[seat],
      old = before.players[seat];
    p.field.forEach((unit, i) => {
      const prev = old.field[i];
      if (!unit || unit.id !== prev?.id) return;
      const delta = power(s, seat, i) - power(before, seat, i);
      const effect =
        (unit.effects?.length ?? 0) > (prev.effects?.length ?? 0)
          ? unit.effects?.at(-1)
          : undefined;
      const trigger =
        before.check && actor(before) === seat ? short(before.check) : "";
      const origin = effect?.source.split(" · ")[0].split(", ").at(-1);
      const source =
        origin ||
        (s.turn !== before.turn
          ? "Turn change"
          : unit.key === 1
            ? "Alfred · Allies"
            : unit.key === 41
              ? "Randolf"
              : short(unit));
      const parts: string[] = [];
      if (delta && !skipPower && s.turn===before.turn && !(before.attack && !s.attack && delta<0))
        parts.push(
          source + " · " + signed(delta) + (effect ? " "+effect.duration.toLowerCase() : ""),
        );
      if (unit.critical > prev.critical)
        parts.push((trigger || short(unit)) + " · +1 ★");
      if (!unit.rest && prev.rest && s.turn === before.turn)
        parts.push((trigger || short(unit)) + " · Stand");
      if (i === 1 && trigger && p.damage.length < old.damage.length)
        parts.push(trigger + " · Heal");
      if (parts.length)
        changes.push({ seat, slot: i, label: parts.join(" / ") });
    });
  }
  return changes;
}
export function showChanges(
  root: HTMLElement,
  before: State,
  s: State,
  speed: number,
  reduced: boolean,
  skipPower=false,
) {
  for (const { seat, slot, label } of changeLabels(before, s, skipPower)) {
    const node = document.createElement("div");
    node.className = "changeLabel";
    node.dataset.slot = seat + "-" + slot;
    node.dataset.unit = s.players[seat].field[slot]!.id;
    const earlier = root.querySelector<HTMLElement>(
      '.changeLabel[data-slot="' + node.dataset.slot + '"]',
    );
    earlier?.remove();
    node.setAttribute("role", "status");
    node.style.left = slotX(slot) / 21.6 + "%";
    node.style.top = slotY(seat, slot) / 10 + "%";
    node.textContent = label;
    root.querySelector(".arena")?.append(node);
    if (!reduced)
      node.animate(
        [
          { opacity: 0, translate: "0 0.7cqw" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 170 / speed, fill: "backwards" },
      );
    window.setTimeout(() => node.remove(), 1500 / speed);
  }
}
