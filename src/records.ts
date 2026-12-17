import { rules } from "./legacy";
import { actor, applyRecorded, type Move, type State } from "./game";
import { newMatch } from "./session";
import { builtins, type Deck } from "./workshop";
import { GuardDraft } from "./match";
export const opponents = [
  {
    name: "Elia",
    rank: "Beginner",
    bio: "Builds steady columns and attacks the center. A good first match.",
    deck: 0,
    art: 42,
  },
  {
    name: "Rin",
    rank: "Intermediate",
    bio: "Retires key Allies and pressures your hand with repeated attacks.",
    deck: 1,
    art: 4,
  },
  {
    name: "Lyra",
    rank: "Advanced",
    bio: "Builds strong columns and saves guards for close battles.",
    deck: 0,
    art: 9,
  },
];
export const defaults = {
  presentation: "Cinematic",
  stepEffects: false,
  mute: false,
  volume: 65,
  speed: 1,
  reduced: false,
  shake: false,
  hints: true,
  confirm: true,
  warnRide: false,
  warnAttack: false,
  warnReplace: false,
  warnDiscard: false,
  warnLethal: false,
};
export type Profile = { name: string; art: number };
import { remember, summarize, type Career, type Recap } from "./journey";
export type Run = {
  aiProfile?: import("./ai-plans").AIProfile;
  recap?: Recap;
  test?: boolean;
  anchor?: number;
  difficulty?: number;
  campaign?: number;
  imported?: boolean;
  bookmarks?: number[];
  setup: Parameters<typeof newMatch>[0] & { lists: [Deck, Deck] };
  selection?: {
    card: string;
    confirmMove?: Move;
    paymentIds?: string[];
    discard?: string;
    cost?: Move;
    stride?: string[];
    effect?: Move;
    target?: number;
    paid?: number[];
    attacker?: number;
    defender?: number;
    confirmedBoost?: boolean;
    trigger?: Move["kind"];
  };
  level: number;
  version: string;
  profile: Profile;
  started: number;
  elapsed: number;
  events: {
    move: Move;
    seat: number;
    at: number;
    turn?: number;
    phase?: string;
  }[];
  guards: Move[];
  redraw: string[];
  result?: {
    won: boolean;
    reason: string;
    turn: number;
    damage: number;
    finished: number;
  };
};
export type LessonSave = {
  seed: number;
  moves: Move[];
  guards: Move[];
  selected: string;
  marks: string[];
  target: boolean;
};
export type Data = {
  career?: Career;
  checkpoints?: Record<number, LessonSave>;
  version: 1;
  profile: Profile;
  prefs: typeof defaults;
  equipped: string;
  decks: Deck[];
  draft?: Deck;
  lessons: number[];
  active?: Run;
  history: Run[];
  onlineResults?: OnlineResult[];
  queuedVersion?: {match:string;key:string};
};
export type OnlineResult = {
  deckVersion?:string;
  rivalPersona?:number;
  id: string;
  opponent: string;
  won: boolean;
  turn: number;
  finished: number;
};
export function fresh(): Data {
  return {
    version: 1,
    profile: { name: "Raphael", art: 1 },
    prefs: { ...defaults },
    equipped: builtins[0].id,
    decks: [],
    history: [],
    lessons: [0, 0, 0, 0],
  };
}
const slot = "vanonline.local.1";
const version = "legacy1.5-cards1-engine1";
const archive = new WeakMap<Data, string>();
const retired = (key: number) => key >= 101 && key <= 110;
const containsRetired = (d: Deck) =>
  d.ride.some(retired) ||
  d.g.some(retired) ||
  d.units.some(([key]) => retired(key));
function migrateCatalog(data: Data, raw: string) {
  const affected = (r: Run) => r.setup.lists.some(containsRetired);
  const backup = () => archive.set(data, raw);
  if (data.profile.art === 101) data.profile.art = 9;
  for (const d of data.decks) {
    if (!containsRetired(d)) continue;
    backup();
    d.units = d.units.filter(([key]) => !retired(key));
    d.ride = d.ride.map((key) => (retired(key) ? 0 : key));
    d.g = d.g.filter((key) => !retired(key));
    if (data.equipped === d.id) data.equipped = builtins[0].id;
  }
  if (data.equipped === "mix") data.equipped = builtins[0].id;
  if (data.active && affected(data.active)) {
    backup();
    delete data.active;
  }
  if (data.history.some(affected)) {
    backup();
    data.history = data.history.filter((r) => !affected(r));
  }
}
const original = new WeakMap<Data, string | null>();
function validList(deck: Deck) {
  const key = (k: number) => Number.isSafeInteger(k) && k >= 0;
  return (
    !!deck &&
    typeof deck.name === "string" &&
    typeof deck.id === "string" &&
    /^[a-zA-Z0-9_-]+$/.test(deck.id) &&
    typeof deck.nation === "string" &&
    Array.isArray(deck.units) &&
    deck.units.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        key(row[0]) &&
        Number.isSafeInteger(row[1]) &&
        row[1] > 0,
    ) &&
    Array.isArray(deck.g) &&
    deck.g.every(key) &&
    Array.isArray(deck.ride) &&
    deck.ride.length === 4 &&
    deck.ride.every(key)
  );
}

export function loadData(
  storage: Pick<Storage, "getItem"> = localStorage,
): Data {
  const raw = storage.getItem(slot);
  if (raw === null) {
    const empty = fresh();
    original.set(empty, null);
    return empty;
  }
  const d = JSON.parse(raw);
  if (
    d?.version !== 1 ||
    typeof d.profile?.name !== "string" ||
    !d.prefs ||
    !Array.isArray(d.lessons) ||
    !Array.isArray(d.decks) ||
    !Array.isArray(d.history) ||
    (d.onlineResults !== undefined && !Array.isArray(d.onlineResults))
  )
    throw Error("Unrecognized save version");
  const ids = new Set(builtins.map((x) => x.id));
  for (const deck of d.decks) {
    if (!validList(deck) || ids.has(deck.id))
      throw Error("Invalid deck record");
    ids.add(deck.id);
  }
  if (
    d.draft !== undefined &&
    (!validList(d.draft) || builtins.some((x) => x.id === d.draft?.id))
  )
    throw Error("Invalid draft record");
  d.prefs = { ...defaults, ...d.prefs };
  migrateCatalog(d, raw);
  for (const r of d.history) remember(d,r);
  original.set(d, raw);
  return d;
}
export function saveData(
  data: Data,
  storage: Pick<Storage, "setItem"> &
    Partial<Pick<Storage, "getItem">> = localStorage,
) {
  if (
    storage.getItem &&
    original.has(data) &&
    original.get(data) !== storage.getItem(slot)
  )
    throw Error("A newer save exists in another tab.");
  const encoded = JSON.stringify(data);
  // Preserve incompatible replay snapshots before writing a cleaned save.
  const prior = archive.get(data);
  if (prior && storage.getItem?.(slot + ".before-retirement") == null)
    storage.setItem(slot + ".before-retirement", prior);
  storage.setItem(slot, encoded);
  archive.delete(data);
  original.set(data, encoded);
}
export function beginRun(
  human: Deck,
  ai: Deck,
  level: number,
  seed: number,
  profile = fresh().profile,
): Run {
  return {
    setup: {
      timing: 2,
      roundTwo: true,
      approvedSet: true, personaSet: true, supportSet: true, chainSet: true, eligibilitySet: true,
      id: crypto.randomUUID(),
      team: human.team,
      seed,
      lists: structuredClone([human, ai]),
      format: rules.version,
    },
    level,
    version,
    profile: { ...profile },
    started: Date.now(),
    elapsed: 0,
    events: [],
    guards: [],
    redraw: [],
  };
}
export function record(r: Run, s: State, move: Move) {
  r.events.push({
    move: structuredClone(move),
    seat: actor(s),
    at: r.elapsed,
    phase: s.phase,
    turn: s.turn,
  });
}
export function reconstruct(r: Run, count = r.events.length) {
  if (r.version !== version || !opponents[r.level])
    throw Error("Match requires an earlier game version");
  let s = newMatch(r.setup).state;
  for (const e of r.events.slice(0, count)) {
    if (actor(s) !== e.seat) throw Error("Invalid recorded turn");
    s = applyRecorded(s, e.move);
  }
  return s;
}
export function recover(r: Run) {
  let state = reconstruct(r);
  const draft = r.guards.length ? new GuardDraft(state) : undefined;
  if (draft) for (const m of r.guards) state = draft.add(m);
  return { state, draft };
}
export function finish(data: Data, r: Run, s: State) {
  if (!data.history.some((x) => x.setup.id === r.setup.id)) {
    r.result = {
      won: s.winner === 0,
      reason: s.reason || "Surrender",
      turn: s.turn,
      damage: s.players[0].damage.length,
      finished: Date.now(),
    };
    r.recap = summarize(r,s);
    if (!r.test) data.history.unshift(r);
    remember(data,r);
  }
  if (data.active?.setup.id === r.setup.id) delete data.active;
}
export const clock = (ms: number) =>
  [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
