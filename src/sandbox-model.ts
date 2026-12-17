import { z } from "zod";
import { policy } from "./ai";
import { info, isOrder, rules, type Card } from "./cards";
import { Journal, type Row } from "./events";
import {
  actor,
  apply,
  legal,
  ready,
  start,
  type Move,
  type Player,
  type Seat,
  type State,
} from "./game";
import { exportList, importList } from "./lab-lists";
import { recommendations } from "./recommendations";
import { routePosition, MissingRouteCard } from "./routes";
import { builtins, checkDeck, type Deck } from "./workshop";

const id = z.string().min(1).max(32);
const ids = z.array(id).max(54);
const side = z.strictObject({
  list: z.string().max(16384),
  deck: ids.min(1),
  hand: ids,
  soul: ids,
  drop: ids,
  damage: ids.max(5),
  down: ids.max(5),
  ride: ids.max(3),
  history: ids.min(1),
  field: z.array(id.nullable()).length(6),
  rest: ids.max(6),
});
const schema = z.strictObject({
  format: z.literal("vanonline.sandbox"),
  version: z.literal(1),
  roundTwo: z.boolean().optional(),
  approvedSet: z.boolean().optional(),
  personaSet: z.boolean().optional(),
  supportSet: z.boolean().optional(),
  chainSet: z.boolean().optional(),
  eligibilitySet: z.boolean().optional(),
  rules: z.literal(rules.version),
  seed: z.int().min(0).max(4294967295),
  turn: z.int().min(1).max(999),
  active: z.union([z.literal(0), z.literal(1)]),
  phase: z.enum(["ride", "main", "battle"]),
  players: z.tuple([side, side]),
});
const maxMoves = 256;
const saved = schema.extend({
  moves: z.array(z.string().max(1024)).max(maxMoves),
});
export type Setup = z.infer<typeof schema>;
type Layout = z.infer<typeof side>;
export const piles = [
  "deck",
  "hand",
  "ride",
  "soul",
  "drop",
  "damage",
] as const;
const identify = (c: Card) => c.id;

function layout(p: Player, d: Deck): Layout {
  return {
    list: exportList(d),
    hand: p.hand.map(identify),
    deck: p.deck.map(identify),
    ride: p.ride.map(identify),
    soul: p.soul.map(identify),
    drop: p.drop.map(identify),
    history: p.history.map(identify),
    field: p.field.map((c) => c?.id ?? null),
    rest: p.field.flatMap((c) => (c?.rest ? [c.id] : [])),
    damage: p.damage.map(identify),
    down: p.damage.filter((c) => !c.up).map(identify),
  };
}

export function scenario(
  index: number,
  deck: Deck = recommendations[index],
): Setup {
  const s = routePosition(index, deck);
  return {
    format: "vanonline.sandbox",
    version: 1,
    roundTwo: true,
    approvedSet: true, personaSet: true, supportSet: true, chainSet: true, eligibilitySet: true,
    rules: rules.version,
    seed: s.seed,
    turn: s.turn,
    active: s.active,
    phase: "battle",
    players: [layout(s.players[0], deck), layout(s.players[1], builtins[1])],
  };
}

// Preserve the actual list, even when the edit removed a lesson's required copy.
export function draftPractice(deck: Deck): Setup {
  checkDeck(deck);
  const route = recommendations.findIndex((d) =>
    d.ride.every((key, i) => key === deck.ride[i]),
  );
  if (route >= 0) {
    try {
      return scenario(route, deck);
    } catch (err) {
      if (!(err instanceof MissingRouteCard)) throw err;
    }
  }
  const s = start(deck.team, 721, 0, [deck, builtins[1]]);
  for (const player of s.players) {
    const persona = player.ride.pop()!;
    player.history.push(...player.ride.splice(0));
    player.soul.push(...player.history);
    player.history.push(persona);
    player.field[1] = ready(persona);
    player.damage = player.deck
      .splice(-2)
      .map((card) => ({ ...card, up: true }));
  }
  return {
    format: "vanonline.sandbox",
    version: 1,
    roundTwo: true,
    approvedSet: true, personaSet: true, supportSet: true, chainSet: true, eligibilitySet: true,
    rules: rules.version,
    seed: s.seed,
    turn: 7,
    active: 0,
    phase: "main",
    players: [layout(s.players[0], deck), layout(s.players[1], builtins[1])],
  };
}

function initial(setup: Setup) {
  const [a, b] = setup.players.map((p, i) =>
    importList(p.list, "sandbox-" + i),
  );
  const s=start(a.team, setup.seed, 0, [a, b]);
  if(setup.approvedSet && setup.roundTwo)for(const p of s.players)p.approvedSet=true;
  if(setup.personaSet && setup.approvedSet && setup.roundTwo)for(const p of s.players){
    p.personaSet=true;
    if(setup.supportSet) p.supportSet=true;
    if(setup.supportSet && setup.chainSet) p.chainSet=true;
    if(p.chainSet && setup.eligibilitySet) p.eligibilitySet=true;
  }
  if(setup.roundTwo)for(const p of s.players)p.roundTwo=true;
  return s;
}

export function changeDeck(setup: Setup, seat: Seat, d: Deck) {
  const s = start(d.team, setup.seed, 0, [d, d]);
  setup.players[seat] = layout(s.players[seat], d);
}

function clearFlags(p: Layout, id: string) {
  p.rest = p.rest.filter((x) => x !== id);
  p.down = p.down.filter((x) => x !== id);
}

// Only editable setup drafts reach here. Occupied Allies return to hand.
export function relocate(p: Layout, id: string, dest: string) {
  const slot = /^field[0-5]$/.test(dest) ? Number(dest.slice(-1)) : -1;
  const pile = piles.find((z) => z === dest);
  if (!pile && slot < 0) throw Error("Choose a valid destination.");
  if (id === p.field[1])
    throw Error("Replace the Persona by moving another card onto it.");
  const source = piles.find((z) => p[z].includes(id));
  const old = p.field.indexOf(id);
  if (source) p[source].splice(p[source].indexOf(id), 1);
  else if (old >= 0) p.field[old] = null;
  else throw Error("Choose a card in this deck.");
  clearFlags(p, id);
  if (pile) {
    p[pile].push(id);
    return;
  }
  const prior = p.field[slot];
  if (prior) {
    clearFlags(p, prior);
    if (slot === 1) p.soul.push(prior);
    else p.hand.push(prior);
  }
  p.field[slot] = id;
  if (slot === 1) p.history.push(id);
}

// Reconstruct every physical copy from validated decks. No imported State,
// prompt, extra modifier, player metadata or log is trusted.
function arrange(p: Player, d: Layout) {
  const all = [...p.deck, ...p.hand, ...p.ride, p.history[0]];
  const cards = new Map(all.map((c) => [c.id, c]));
  const get = (id: string) => {
    const card = cards.get(id);
    if (!card) throw Error("Unknown card or wrong owner in setup.");
    return card;
  };
  const placed = [
    ...piles.flatMap((z) => d[z]),
    ...d.field.flatMap((x) => (x ? [x] : [])),
  ];
  if (placed.length !== all.length || new Set(placed).size !== all.length)
    throw Error("Each physical copy must occur exactly once.");
  if (!d.field[1] || d.field[1] !== d.history.at(-1))
    throw Error("The Persona must match the final ride.");
  if (
    d.rest.some((x) => !d.field.includes(x)) ||
    d.down.some((x) => !d.damage.includes(x)) ||
    new Set(d.rest).size !== d.rest.length ||
    new Set(d.down).size !== d.down.length
  )
    throw Error("Invalid Rest or damage orientation.");
  if (
    d.ride.some((x) => !p.ride.some((c) => c.id === x) || d.history.includes(x))
  )
    throw Error("Only unused Ride Deck copies belong in Ride.");
  p.history = d.history.map(get);
  p.field = d.field.map((x) => {
    if (!x) return null;
    if (isOrder(get(x))) throw Error("Only units can occupy field circles.");
    return { ...ready(get(x)), rest: d.rest.includes(x) };
  });
  p.deck = d.deck.map(get);
  p.hand = d.hand.map(get);
  p.soul = d.soul.map(get);
  p.drop = d.drop.map(get);
  p.ride = d.ride.map(get);
  p.damage = d.damage.map((x) => ({ ...get(x), up: !d.down.includes(x) }));
}

export function restore(setup: Setup): State {
  if (!schema.safeParse(setup).success)
    throw Error(
      "Check the turn, cards and phase. Keep one card in each deck and at most five damage.",
    );
  const s = initial(setup);
  for (const seat of [0, 1] as const)
    arrange(s.players[seat], setup.players[seat]);
  s.active = setup.active;
  s.turn = setup.turn;
  s.phase = setup.phase;
  const p = s.players[s.active];
  s.openingGrade = info(
    (s.phase !== "ride" && p.history.at(-2)) || p.field[1]!,
  ).grade;
  s.log = [
    importList(setup.players[0].list, "sandbox").name + " · Practice battle",
  ];
  return s;
}

type Frame = { state: State; rows: Row[]; command: string };
export class Sandbox {
  private frames: Frame[];
  readonly setup: Setup;
  constructor(setup: Setup) {
    this.setup = structuredClone(setup);
    this.frames = [{ state: restore(this.setup), rows: [], command: "" }];
    // The list importer ignores unknown metadata. Never forward the input text.
    for (const player of this.setup.players)
      player.list = exportList(importList(player.list, "sandbox"));
  }
  get state() {
    return this.frames.at(-1)!.state;
  }
  get rows() {
    return this.frames.at(-1)!.rows;
  }
  get cursor() {
    return this.frames.length - 1;
  }
  play(m: Move) {
    if (this.cursor >= maxMoves)
      throw Error("Practice limit reached. Retry or return to Setup.");
    const state = apply(this.state, m);
    const journal = new Journal();
    journal.rows = this.rows;
    journal.commit(this.state, state, m);
    this.frames.push({ state, rows: journal.rows, command: JSON.stringify(m) });
  }
  auto() {
    const p = this.state.players[actor(this.state)];
    this.play(policy(this.state, 2, p.field[1]!.key));
  }
  undo() {
    if (this.cursor) this.frames.pop();
  }
  retry() {
    this.frames.length = 1;
  }
  save() {
    return JSON.stringify({
      ...this.setup,
      moves: this.frames.slice(1).map((f) => f.command),
    });
  }
  static load(raw: string) {
    if (raw.length > 100000)
      throw Error("Scenario exceeds 100,000 characters.");
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw Error("Paste a complete scenario JSON.");
    }
    const result = saved.safeParse(value);
    if (!result.success)
      throw Error("Expected a valid Legacy Prem sandbox v1 scenario.");
    const { moves, ...setup } = result.data;
    const game = new Sandbox(setup);
    for (const command of moves) {
      const m = legal(game.state).find((x) => JSON.stringify(x) === command);
      if (!m)
        throw Error("Illegal decision at step " + (game.cursor + 1) + ".");
      game.play(m);
    }
    return game;
  }
}
