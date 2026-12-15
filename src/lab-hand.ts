import { cards, type Card } from "./cards";
import { apply, legal, start, type State } from "./game";
import { builtins, type Deck } from "./workshop";
import { sample, portrait, escapeText as esc } from "./visuals";

export function openHand(deck: Deck, seed: number) {
  const game = start(deck.team, seed, 0, [deck, builtins[0]]);
  game.redrawSeat = 0;
  return game;
}
function redraw(state: State, ids: string[]) {
  const player = apply(state, { kind: "redraw", ids });
  return apply(player, { kind: "redraw", ids: [] });
}
// Stay on the match rules path, including mandatory start-of-turn choices.
export function advanceHand(state: State, ids: string[]) {
  let next =
    state.phase === "redraw"
      ? redraw(state, ids)
      : apply(state, { kind: "ride", id: ids[0] });
  for (let i = 0; i < 100; i++) {
    const moves = legal(next);
    if (
      next.active === 0 &&
      (moves.some((m) => m.kind === "ride") ||
        cards[next.players[0].field[1]!.key].grade === 3)
    )
      return next;
    const action =
      moves.find((m) => ["skip", "main", "end", "battle"].includes(m.kind)) ??
      moves[0];
    if (!action) break;
    next = apply(next, action);
  }
  throw Error("This ride sequence needs manual play. Try Test vs AI.");
}

export function trialBatch(d: Deck, seed: number, n: number) {
  const counts = { sentinel: 0, grade1: 0, grade2: 0, target: 0, pair: 0 };
  let totalRedrawn = 0;
  for (let i = 0; i < n; i++) {
    const state = openHand(d, (seed + i) >>> 0);
    const ids = state.players[0].hand
      .filter((c) => cards[c.key].grade === 3 || cards[c.key].trigger)
      .map((c) => c.id);
    totalRedrawn += ids.length;
    const hand = redraw(state, ids).players[0].hand.map((c) => cards[c.key]);
    if (hand.some((c) => c.sentinel)) counts.sentinel++;
    if (hand.some((c) => c.grade === 1)) counts.grade1++;
    if (hand.some((c) => c.grade === 2)) counts.grade2++;
    if (hand.some((c) => c.name === cards[d.ride[3]].name)) counts.target++;
    if ([2, 4024].every((key) => hand.some((c) => c.key === key)))
      counts.pair++;
  }
  return { seed, n, counts, totalRedrawn };
}

function trialView(d: Deck, results: ReturnType<typeof trialBatch>) {
  const { n, seed, counts, totalRedrawn } = results;
  const stat = (name: string, num: number) =>
    `<li>${esc(name)} · ${num}/${n} (${((num * 100) / n).toFixed(1)}%)</li>`;
  return `<div class="labReport"><b>Simulated · ${n} hands · seeds ${seed}–${(seed + n - 1) >>> 0}</b>
    <p>Redraw all triggers and grade 3s once. Average returned · ${(totalRedrawn / n).toFixed(2)}. Includes the first turn draw, before riding.</p>
    <ul>${stat("At least one Sentinel", counts.sentinel)}${stat("Grade 1", counts.grade1)}${stat("Grade 2", counts.grade2)}${stat(cards[d.ride[3]].name, counts.target)}${d.ride[3] === 5002 ? stat("Both named Blasters", counts.pair) : ""}</ul></div>`;
}

export class HandLab {
  state: State;
  selected: string[] = [];
  results?: ReturnType<typeof trialBatch>;
  constructor(
    private deck: Deck,
    public seed: number,
  ) {
    this.state = openHand(deck, seed);
  }
  toggle(i: number) {
    const id = this.state.players[0].hand[i].id;
    this.selected = this.selected.includes(id)
      ? this.selected.filter((x) => x !== id)
      : this.state.phase === "redraw"
        ? [...this.selected, id]
        : [id];
  }
  commit() {
    this.state = advanceHand(this.state, this.selected);
    this.selected = [];
  }
  test(n: 100 | 1000, seed = this.seed) {
    this.results = trialBatch(this.deck, seed, n);
  }
  html() {
    const p = this.state.players[0],
      grade = cards[p.field[1]!.key].grade;
    const redraw = this.state.phase === "redraw",
      done = grade === 3;
    const item = (c: Card, i: number) => {
      const chosen = this.selected.includes(c.id);
      return `<button class="key photo" data-ui="chooseHand:${i}" aria-pressed="${chosen}" ${done ? "disabled" : ""}>${portrait(sample(c.key), 0, chosen ? (redraw ? "Return" : "Discard") : "", "deck")}</button>`;
    };
    return `<div class="labHand">
      <div class="labActions"><strong>${redraw ? "Select cards to redraw" : done ? "Grade 3 reached" : "Discard one to ride " + esc(cards[p.ride[0].key].name)}</strong>
        ${done ? "" : `<button class="key cta" data-ui="commitHand" ${!redraw && !this.selected.length ? "disabled" : ""}>${redraw ? (this.selected.length ? "Redraw " + this.selected.length : "Keep all") : "Discard & ride"}</button>`}
        <button class="key" data-ui="resetHand">Reset</button><button class="key" data-ui="newHand">New hand</button></div>
      <div class="labCards">${p.hand.map(item).join("")}</div>
      <p>Persona · ${esc(cards[p.field[1]!.key].name)}　/　Deck ${p.deck.length}　/　Drop · ${p.drop.map((c) => esc(cards[c.key].name)).join(", ") || "Empty"}</p>
      <div class="labActions"><label>Seed <input id="labSeed" type="number" min="0" max="4294967295" value="${this.seed}"></label><button class="key" data-ui="setSeed">Deal</button>
        <button class="key" data-ui="trial:100">100 trials</button><button class="key" data-ui="trial:1000">1,000 trials</button></div>
      ${this.results ? trialView(this.deck, this.results) : ""}
      <small>You go first. Each ride advances to your next draw until grade 3. Battles and optional skills are skipped where possible. Other choices use the first legal option.</small>
    </div>`;
  }
}
