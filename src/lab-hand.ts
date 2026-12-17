import { cards, type Card } from "./cards";
import { apply, legal, start, type State } from "./game";
import { builtins, problem, type Deck } from "./workshop";
import { sample, portrait, escapeText as esc } from "./visuals";
import { revisions } from "./lab-lists";
import { HandPractice } from "./hand-practice";
import { practiceView } from "./hand-practice-view";
import { preset, routes, trial } from "./analyzer";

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

// Use the same deals as the draw sample. The analyzer models the attack
// window, not whether the rival will guard or a future drive will succeed.
function routeView(deck: Deck, seed: number) {
  const index = routes.findIndex(r => r.boss === deck.ride[3]);
  if (index < 0) return "<small>No measured combo route for this boss.</small>";
  const settings = preset(index);
  settings.mulligan = "default";
  let measured = 0, starts = 0, conditional = 0;
  const reasons = new Map<string, number>();
  for (let i = 0; i < 10; i++) {
    try {
      const result = trial(deck, settings, (seed + i) >>> 0);
      if (result.unknown) continue;
      measured++;
      if (result.start) {
        starts++;
        if (result.reason === "hit" || result.reason === "drive") conditional++;
      } else reasons.set(result.reason, (reasons.get(result.reason) ?? 0) + 1);
    } catch {
      // A custom list can reach an unsupported choice. Count it as unmeasured.
    }
  }
  const failures = [...reasons].map(([reason, n]) => n + " × " + esc(reason));
  return `<small>First 10 deals · scripted play through turn 3 · ${10 - measured} unmeasured</small>
    <small>Legal starts · ${starts}/${measured} · ${conditional} require ${settings.boss === 2009 ? "a grade 2 or 3 drive" : "a hit"}</small>
    <small>Misses · ${failures.join(" / ") || "None measured"}</small>`;
}

type Comparison = { deck: Deck; label: string };

export class HandLab {
  state: State;
  selected: string[] = [];
  results?: ReturnType<typeof trialBatch>;
  private manual?: HandPractice;
  private versions: Comparison[];
  private comparison = "";
  private revisionError = "";
  constructor(
    private deck: Deck,
    public seed: number,
    saved: Deck[] = [],
  ) {
    this.state = openHand(deck, seed);
    this.versions = saved.filter(d => !problem(d)).map(d => ({
      deck: d, label: "Saved · " + d.name,
    }));
    try {
      if (typeof localStorage !== "undefined") {
        const history = revisions(deck.id).filter(r => !problem(r.deck)).map(r => ({
          deck: r.deck, label: (r.label||r.deck.name) + " · " + new Date(r.stamp).toLocaleString(),
        }));
        this.versions.unshift(...history);
      }
    } catch {
      this.revisionError = "Earlier revisions could not be read.";
    }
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
    this.comparison = "";
    this.results = trialBatch(this.deck, seed, n);
  }
  compare(index: number, seed = this.seed) {
    const saved = this.versions[index];
    if (!saved) throw Error("Choose an available deck version.");
    const report = ({ deck, label }: Comparison) =>
      `<h3>${esc(label)}</h3>${trialView(deck, trialBatch(deck, seed, 100))}${routeView(deck, seed)}`;
    this.comparison = `<div class="labReport"><b>Matched seeds · 100 deals per list</b>
      <small>You go first against the Royal Paladin starter. Conditional starts still need the indicated outcome.</small>
      ${report({ deck: this.deck, label: "Current · " + this.deck.name })}${report(saved)}</div>`;
    this.results = undefined;
  }
  practice(index: number) {
    if (index === -1) {
      this.manual = new HandPractice(this.state, this.selected);
      this.selected = [];
    } else if (!this.manual) throw Error("Start practice from the opening hand.");
    else if (index === -2) this.manual.undo();
    else if (index === -3) this.manual.continue();
    else this.manual.play(index);
    this.state = this.manual.state;
  }
  html() {
    if (this.manual) return practiceView(this.manual, this.seed);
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
      ${redraw ? `<div class="labActions"><button class="key cta" data-ui="handPractice:-1">Play 3 turns</button>
        <small>Use this hand and ${this.selected.length ? "return " + this.selected.length + " selected" : "keep all"} · Seed ${this.seed} · Practice only</small></div>` : ""}
      <p>Persona · ${esc(cards[p.field[1]!.key].name)}　/　Deck ${p.deck.length}　/　Drop · ${p.drop.map((c) => esc(cards[c.key].name)).join(", ") || "Empty"}</p>
      <div class="labActions"><label>Seed <input id="labSeed" type="number" min="0" max="4294967295" value="${this.seed}"></label><button class="key" data-ui="setSeed">Deal</button>
        <button class="key" data-ui="trial:100">100 trials</button><button class="key" data-ui="trial:1000">1,000 trials</button></div>
      ${this.versions.length ? `<details class="labRelations"><summary>Compare versions · same seeds</summary>
        <div class="labActions">${this.versions.map((row, i) =>
          `<button class="key" data-ui="handCompare:${i}">${esc(row.label)}</button>`).join("")}</div></details>` : ""}
      ${this.revisionError ? "<small>" + this.revisionError + "</small>" : ""}
      ${this.results ? trialView(this.deck, this.results) : this.comparison}
      <small>You go first. Each ride advances to your next draw until grade 3. Battles and optional skills are skipped where possible. Other choices use the first legal option.</small>
    </div>`;
  }
}
