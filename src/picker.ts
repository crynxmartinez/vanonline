import { badge } from "./skill-ui";
import { actor, legal, type State, type Move } from "./game";
import { info, matchesCard, type Card } from "./cards";
import { portrait, escapeText as esc, sample } from "./visuals";
import type { Step } from "./abilities";

type Group = { card: Card; moves: Extract<Move, { kind: "pick" }>[] };
export function usesGallery(step: Step) {
  return (
    step.kind === "find" ||
    step.kind === "legion" ||
    step.kind === "soul" ||
    (step.kind === "effect" &&
      [
        "library",
        "soulPick",
        "vent",
        "shieldon",
        "search02",
        "drop02",
      ].includes(step.mode))
  );
}
export function groups(s: State) {
  const step = s.steps[0],
    p = s.players[0],
    rows = new Map<number, Group>();
  if (actor(s) || !step || !usesGallery(step)) return [];
  const searching =
    step.kind === "effect" &&
    step.mode === "library" &&
    !/^\??order/.test(step.sequence?.ops[0] ?? "");
  for (const m of legal(s)) {
    if (m.kind !== "pick") continue;
    const card =
      step.kind === "effect" && step.mode === "library"
        ? p.deck[m.value]
        : step.kind === "find" ||
            (step.kind === "effect" &&
              ["shieldon", "search02", "drop02"].includes(step.mode))
          ? sample(m.value)
          : step.kind !== "legion"
            ? p.soul[m.value]
            : p.drop[m.value];
    const key = searching ? card.key : m.value;
    const group = rows.get(key) ?? { card, moves: [] };
    group.moves.push(m);
    rows.set(key, group);
  }
  const result = [...rows.values()];
  return searching ? result.sort((a, b) => a.card.key - b.card.key) : result;
}
const searches = {
  gancelot: ["Blaster Blade", "Open front Ally circle"],
  bladeCall: ["Blaster Blade · +3,000","Choose Ally circle"],
  recruit: ["Grade 2 or lower unit", "Choose Ally circle"],
  scout: ["Llew or Flogal", "Choose Ally circle"],
  search: ["Grade 1 or lower unit", "Add to hand"],
  exchange: ["Blaster Blade", "Add to hand"],
  bladeRide: ["Blaster Blade", "Ride"],
  alephRide: ["Aleph", "Ride"],
};
function instruction(step: Step) {
  if(step.kind==="effect"&&step.approved)return [step.approved.label,info({key:step.key}).name,"Select"];
  if (step.kind === "effect" && step.sequence)
    return [
      step.sequence.label ?? "Choose from Soul",
      info(step.sequence.card).name + " · " + step.remaining + " remaining",
      "Select",
    ];
  if (step.kind === "find") {
    const [target, next] = searches[step.search];
    return ["Search your deck", "Cost paid · Choose up to 1 · " + target, next];
  }
  if (step.kind === "legion")
    return [
      "Return from Drop",
      step.remaining + " remaining · Choose one card",
      "Return to deck",
    ];
  if (
    step.kind === "effect" &&
    (step.mode === "search02" || step.mode === "drop02")
  ) {
    const title =
      step.mode === "drop02"
        ? "Call from Drop"
        : step.key === 2021
          ? "Top cards"
          : "Search your deck";
    const next =
      step.key === 2026
        ? "Send to Drop"
        : step.key === 2031
          ? "Ride"
          : [2024, 2030].includes(step.key)
            ? "Add to hand"
            : "Choose circle";
    return [
      title,
      info({ key: step.key }).name + " · " + step.remaining + " remaining",
      next,
    ];
  }
  if (step.kind === "effect" && step.mode === "shieldon")
    return [
      "Search for Shieldon",
      "Choose up to one · Shuffle after searching",
      "Add to hand",
    ];
  if (step.kind === "soul" || (step.kind === "effect" && step.mode === "vent"))
    return [
      "Vent from Soul",
      step.remaining + " remaining · Choose one card",
      "Move to Drop",
    ];
  throw Error("Unexpected search");
}
export class CardPicker {
  selected?: Group;
  batch?: ReturnType<typeof import("./payment").payment>;
  staged: string[] = [];
  search = "";
  grade = "";
  scroll = 0;
  focus = "";
  readonly rows: Group[];
  constructor(readonly state: State) {
    this.rows = groups(state);
  }
  resolve(s: State) {
    if (s !== this.state || !this.selected) return;
    const { card, moves } = this.selected;
    return groups(s).find(
      (row) =>
        row.moves[0].value === moves[0].value &&
        row.card.id === card.id &&
        row.card.key === card.key,
    )?.moves[0];
  }
  html() {
    const s = this.state,
      step = s.steps[0];
    const [title, subtitle, next] = instruction(step);
    const filtered = this.rows.filter(
      ({ card }) =>
        matchesCard(card, this.search) &&
        (!this.grade || String(info(card).grade) === this.grade),
    );
    const filter =
      this.rows.length > 5
        ? `<input id="choiceSearch" type="search" placeholder="Name, race, skill or ID" aria-label="Filter by title, name, race, clan, nation, skill text or card ID" value="${esc(this.search)}"><select aria-label="Filter by grade" id="choiceGrade"><option value="">All grades</option>${[
            ...new Set(this.rows.map((r) => info(r.card).grade)),
          ]
            .sort()
            .map(
              (g) =>
                `<option value="${g}" ${String(g) === this.grade ? "selected" : ""}>Grade ${g}</option>`,
            )
            .join("")}</select>`
        : "";
    const clear =
      '<button data-action="gallery:clear" class="key">Clear filters</button>';
    const selected = this.selected;
    return `<div class="shade"><section role="dialog" aria-modal="true" aria-label="${title}" class="pickPanel">
 <div class="pickTop"><div><h2>${step.kind === "soul" || (step.kind === "effect" && step.mode === "vent") ? badge("Vent", step.remaining) + " from Soul" : title}</h2><span>${this.batch ? "Select cards to Vent · Tap again to remove" : subtitle}</span></div>${filter}</div>
 <div class="pickGrid">${
   filtered
     .map((row) => {
       const index = this.rows.indexOf(row);
       return `<button class="pickCard" data-action="gallery:${index}" aria-pressed="${this.batch ? this.staged.includes(row.card.id) : row === selected}">${portrait(row.card, row.moves.length, step.kind === "find" || (step.kind === "effect" && ["shieldon", "search02", "drop02", "library"].includes(step.mode)) ? "" : "#" + (row.moves[0].value + 1), "library")}</button>`;
     })
     .join("") ||
   (this.rows.length
     ? "<div>No matches " + clear + "</div>"
     : "<div>No eligible cards.</div>")
 }</div>
 <div class="pickBottom">${legal(s).some((m) => m.kind === "skip") ? `<button class="key" data-action="skip">${step.kind === "effect" && step.mode === "vent" ? "Decline" : step.kind === "effect" && step.sequence ? "Done" : step.kind === "effect" && step.mode === "drop02" ? "Finish" : step.kind === "effect" && step.key === 2021 ? "Finish &amp; shuffle" : "Take none &amp; shuffle"}</button>` : ""}
 ${this.batch && this.staged.length ? '<button class="key" data-action="clearCost">Back</button>' : ""}
 <span aria-live="polite">${this.batch ? this.staged.length + " / " + this.batch.count + " selected" : selected ? "✓ " + esc(info(selected.card).name) : "Select a card"}</span>
 ${selected && filtered.length && !filtered.includes(selected) ? clear : ""}
 <button class="key" data-action="gallery:detail" ${!selected ? "disabled" : ""}>Details</button>
 <button class="key cta" data-action="gallery:confirm" ${(this.batch ? this.staged.length !== this.batch.count : !selected) ? "disabled" : ""}>${this.batch ? "Confirm Vent" : next} ›</button></div></section></div>`;
  }
  restore(root: HTMLElement) {
    const grid = root.querySelector(".pickGrid");
    if (!grid) return;
    grid.scrollTop = this.scroll;
    const target = this.focus
      ? root.querySelector<HTMLElement>(
          '[data-action="gallery:' + this.focus + '"]',
        )
      : null;
    (
      target ??
      root.querySelector<HTMLElement>(
        '.pickCard,[data-action="skip"]:not(.mini)',
      )
    )?.focus({ preventScroll: true });
  }
}
