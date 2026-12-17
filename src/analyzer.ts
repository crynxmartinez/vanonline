import { cards, info, skillUsageKey, type Card } from "./cards";
import {
  actor,
  apply,
  legal,
  start,
  type Move,
  type Player,
  type Seat,
  type State,
} from "./game";
import { allies, faceUp } from "./abilities";
import {approvedHook} from "./approved";
import { flushExpansion, onResult } from "./expansions";
import { builtins, type Deck } from "./workshop";

export const zones = [
  "hand",
  "ride",
  "Persona",
  "Ally",
  "soul",
  "drop",
] as const;
export type Piece = {
  zone: (typeof zones)[number];
  keys: readonly number[];
  count: number;
};
export type Settings = {
  boss: number;
  pieces: Piece[];
  first: Seat;
  mulligan: "keep" | "default" | "none";
  deadline: number; // 0 = kept five, otherwise own Main phase
};
export const routes = [
  { boss: 5002, cost: "Move both Blaster Allies to Soul on attack.", flips: 0 },
  { boss: 5005, cost: "Flip 2 and discard another The End after attacking a Persona, even if guarded.", flips: 2 },
  {
    boss: 4008,
    cost: "Boost with Dancing Wolf. On a Persona hit, Flip 2 and discard two, or Flip 1 and discard Stern.",
    flips: 2,
  },
  {
    boss: 2009,
    cost: "Leave a circle open. The call needs a grade 2 or 3 drive check.",
    flips: 0,
  },
  {
    boss: 5009,
    cost: "Flip 1 and discard another Rose on a Persona hit.",
    flips: 1,
  },
  {
    boss: 7002,
    cost: "Have three Allies. After a Persona hit, Flip 1 and discard another Top Idol, or Flip 2.",
    flips: 1,
  },
];

export function preset(index: number): Settings {
  const boss = routes[index].boss;
  const pieces: Piece[] = [{ zone: "Persona", keys: [boss], count: 1 }];
  if (boss === 5002)
    for (const key of [2, 4024])
      pieces.push({ zone: "Ally", keys: [key], count: 1 });
  if (boss === 4008)
    pieces.push(
      { zone: "Ally", keys: [4076], count: 1 },
      { zone: "soul", keys: [4019], count: 1 },
    );
  if (boss === 7002) pieces.push({ zone: "soul", keys: [7011], count: 1 });
  return { boss, pieces, first: 0, mulligan: "keep", deadline: 3 };
}

function pool(p: Player, zone: Piece["zone"]): Card[] {
  if (zone === "Ally") return allies.flatMap((i) => p.field[i] ?? []);
  if (zone === "Persona") return [p.field[1]!];
  return p[zone];
}

// Maximum matching. A flexible requirement can yield its first choice to
// a narrower one. Neither alternatives nor multiple rows reuse a copy.
function missing(pool: Card[], pieces: readonly Piece[]) {
  const goals = pieces.flatMap((piece) =>
    Array<Piece>(piece.count).fill(piece),
  );
  const assigned = new Map<string, Piece>();
  function assign(goal: Piece, visited: Set<string>): boolean {
    for (const c of pool) {
      if (!goal.keys.includes(c.key) || visited.has(c.id)) continue;
      visited.add(c.id);
      const previous = assigned.get(c.id);
      if (!previous || assign(previous, visited)) {
        assigned.set(c.id, goal);
        return true;
      }
    }
    return false;
  }
  return goals.filter((goal) => !assign(goal, new Set()));
}
export function found(p: Player, pieces: readonly Piece[]) {
  return zones.every((zone) => {
    const needed = pieces.filter((piece) => piece.zone === zone);
    return !needed.length || !missing(pool(p, zone), needed).length;
  });
}
const spare = (boss: number) => [5005, 5009, 7002].includes(boss);
function reserves(settings: Settings): Piece[] {
  const kept = settings.pieces.filter((piece) => piece.zone === "hand");
  return spare(settings.boss)
    ? [...kept, { zone: "hand", keys: [settings.boss], count: 1 }]
    : kept;
}
function wanted(settings: Settings, key: number) {
  return (
    ((spare(settings.boss) || settings.boss === 4008) && key === settings.boss) ||
    settings.pieces.some(
      (piece) =>
        ["hand", "Ally"].includes(piece.zone) && piece.keys.includes(key),
    )
  );
}
function returnCards(hand: Card[], settings: Settings) {
  return hand
    .filter((c) => {
      if (settings.mulligan === "none") return false;
      if (settings.mulligan === "keep") return !wanted(settings, c.key);
      return info(c).grade === 3 || info(c).trigger;
    })
    .map((c) => c.id);
}

type Deploy = Extract<Move, { kind: "deploy" }>;
function calls(p: Player, moves: Move[], settings: Settings) {
  const options = moves.filter(
    (m): m is Deploy => m.kind === "deploy" && !p.field[m.slot],
  );
  const units = pool(p, "Ally");
  const needed = missing(
    units,
    settings.pieces.filter((piece) => piece.zone === "Ally"),
  );
  const reserve = p.chainSet && settings.boss === 7002 && faceUp(p).length >= 2
    ? settings.pieces.filter(piece => piece.zone === "hand")
    : reserves(settings);
  const short = missing(p.hand, reserve).length;
  const canSpend = (id: string) =>
    missing(
      p.hand.filter((c) => c.id !== id),
      reserve,
    ).length <= short;
  const center = settings.boss === 4008 && p.field[4]?.key!==4076;
  const fill = settings.boss === 7002 && units.length < 3;
  for (const piece of needed.sort((a, b) => a.keys.length - b.keys.length)) {
    for (const c of p.hand) {
      if (!piece.keys.includes(c.key) || !canSpend(c.id)) continue;
      const call = options.find(
        (m) =>
          m.id === c.id && (!center || (c.key === 4076) === (m.slot === 4)),
      );
      if (call) return call;
    }
  }
  if (fill) return options.find((m) => canSpend(m.id));
}

function pending(s: State, moves: Move[], settings: Settings) {
  const step = s.steps[0],
    p = s.players[0];
  const skip = moves.find((m) => m.kind === "skip");
  const picks = moves.filter((m) => m.kind === "pick");
  if (actor(s) === 0) {
    if (step.kind === "find" && step.search === "exchange")
      return picks.find((m) => m.value === 2) ?? skip;
    if (step.kind === "effect" && (step.sequence || step.approved)) {
      if (step.approved?.op === "link.recover" || step.approved?.op === "link.search")
        return picks[0] ?? skip;
      if (step.approved?.op === "link.trade" && step.approved.boss === settings.boss &&
          !p.hand.some(c => c.key === settings.boss))
        return picks.find(m => !wanted(settings, p.hand[m.value].key)) ?? skip;
      if (step.key===5003 && step.mode==="option" && settings.boss===5002) return picks.find(m=>m.value===2) ?? skip;
      if (step.mode === "look") return picks.at(-1);
      if (
        step.key === 5003 &&
        step.mode === "flip" &&
        settings.boss === 5002 &&
        [2, 4024].some((k) => !p.hand.some((c) => c.key === k))
      )
        return picks[0] ?? skip;
      if (step.mode === "circle")
        return (
          picks.find(
            (m) =>
              !p.field[m.value] && !(settings.boss === 4008 && m.value === 4),
          ) ??
          skip ??
          picks[0]
        );
      if (step.mode === "library") {
        // Only these prompt choices are visible. Rank by name ID, never
        // by distance from the top or by a future draw after shuffling.
        const shown = picks.map((m) => ({ move: m, key: p.deck[m.value].key }));
        const rank = (key: number) => {
          if (
            step.key === 5003 &&
            [2, 4024].includes(key) &&
            ![...p.hand, ...pool(p, "Ally")].some((c) => c.key === key)
          )
            return 0;
          if (wanted(settings, key)) return 1;
          return 2;
        };
        shown.sort((a, b) => rank(a.key) - rank(b.key) || a.key - b.key);
        return shown[0]?.move ?? skip;
      }
    }
  }
  return skip ?? moves[0];
}

// This deterministic policy only receives the acting seat's visible hand,
// public field/damage and current legal choices (including private searches).
export function nextDecision(s: State, settings: Settings): Move | undefined {
  const id = actor(s),
    p = s.players[id];
  if (s.phase === "redraw")
    return {
      kind: "redraw",
      ids: id === 0 ? returnCards(p.hand, settings) : [],
    };
  const moves = legal(s);
  if (s.steps.length) return pending(s, moves, settings);
  if (s.phase === "ride") {
    if (id === 0) {
      const reserve = [
        ...reserves(settings),
        ...settings.pieces.filter((piece) => piece.zone === "Ally"),
      ];
      const score = (c: Card) =>
        missing(
          p.hand.filter((x) => x.id !== c.id),
          reserve,
        ).length *
          10 +
        (settings.boss === 5002 && c.key === 10 ? 1 : 0) +
        (p.chainSet && settings.boss === 4008 && c.key === 4008 ? 1 : 0);
      const discard = [...p.hand].sort((a, b) => score(a) - score(b))[0];
      const ride = moves.find((m) => m.kind === "ride" && m.id === discard?.id);
      if (ride) return ride;
    }
    return (
      moves.find((m) => m.kind === "ride") ??
      moves.find((m) => m.kind === "main")
    );
  }
  if (s.phase === "main") {
    if (id === 0) {
      if (
        settings.boss === 5002 &&
        ![...pool(p, "Ally"), ...p.hand].some((c) => c.key === 2)
      ) {
        const exchange = moves.find(
          (m) => m.kind === "skill" && m.effect === "exchange",
        );
        if (exchange) return exchange;
      }
      const call = calls(p, moves, settings);
      if (call) return call;
    } else if (s.players[0].damage.length < 2) {
      for (const slot of [4, 0, 3]) {
        if (p.field[slot]) continue;
        const call = moves.find(
          (m) =>
            m.kind === "deploy" &&
            m.slot === slot &&
            (slot === 0 || info(p.hand.find((c) => c.id === m.id)!).grade <= 1),
        );
        if (call) return call;
      }
    }
  }
  if (s.phase === "battle" && id === 1 && s.players[0].damage.length < 2) {
    for (const from of [1, 0]) {
      const strikes = moves.filter(
        (m) => m.kind === "strike" && m.from === from && m.to === 1,
      );
      if (strikes.length) return strikes.at(-1);
    }
  }
  return (
    moves.find((m) => ["main", "battle", "end", "pass"].includes(m.kind)) ??
    moves[0]
  );
}

const unknown = "Unmeasured decision";
const accepted = ["hit", "drive", "attack"];
// Probe an isolated payment window. No checks, guard decisions, or results
// from this branch are used to alter the path to the attack.
export function readiness(s: State, settings: Settings): string {
  const p = s.players[0],
    boss = settings.boss;
  const route = routes.find((r) => r.boss === boss);
  if (!route || p.field[1]?.key !== boss) return "Different Persona";
  const held = settings.pieces.filter(piece => piece.zone === "hand");
  const available = faceUp(p).length;
  const sternCopy = p.chainSet && boss === 4008 &&
    !missing(p.hand, [...held, { zone: "hand", keys: [boss], count: 1 }]).length;
  const flips = sternCopy ? 1 : route.flips;
  if (available < flips) return "Need Flip " + flips;
  const riviereFlip = p.chainSet && boss === 7002 && available >= 2;
  if (!riviereFlip && spare(boss) && missing(p.hand, reserves(settings)).length)
    return "Need a spare copy in hand";
  if (boss === 4008) {
    if (p.field[4]?.key !== 4076) return "Need Dancing Wolf behind Stern";
    if (!sternCopy && p.hand.length < 2 + reserves(settings).reduce((n, r) => n + r.count, 0))
      return "Need two free discards";
  }
  const units = pool(p, "Ally");
  if (boss === 2009 && units.length === 5) return "No open Ally circle";
  if (boss === 7002 && units.length < 3) return "Need three Allies";
  if (boss === 5002 && ![2, 4024].every((k) => units.some((c) => c.key === k)))
    return "Need both Blaster Allies";
  const strike = legal(s).find(
    (m) =>
      m.kind === "strike" &&
      m.from === 1 &&
      m.to === 1 &&
      m.boost === (boss === 4008),
  );
  if (!strike) return "No legal Persona attack";
  let branch = apply(s, strike);
  if (boss === 2009) return branch.attack?.drive ? "drive" : "No drive check";
  if (boss !== 5002) {
    if (branch.steps.length) return unknown;
    if (p.approvedSet) {
      // Riviere pays after the hit resolves. Probe current resources only,
      // without drawing checks or assuming the defender survives damage.
      if (boss === 7002) {
        const unit = p.field[1]!;
        if (p.usedSkills?.includes(skillUsageKey(unit, info(unit).skills[p.personaSet?2:1]))) return "Already used this turn";
        return "hit";
      }
      approvedHook(branch,p.personaSet && boss===5005 ? "close" : "hit",0,1,branch.players[0].field[1]!);
    } else {
      onResult(branch, true);
      flushExpansion(branch);
    }
  }
  const payment = branch.steps[0];
  if (boss === 4008 && payment?.kind === "effect" && payment.approved?.op === "chooseCost")
    branch = apply(branch, { kind: "pick", value: sternCopy ? 1 : 0 });
  const costs = sternCopy ? ["discard", "flip"] :
    boss === 5002
      ? p.approvedSet ? ["option","sacrifice","sacrifice"] : ["material02", "material02"]
      : [
          ...Array<string>(route.flips).fill("flip"),
          "discard",
          ...(boss === 4008 ? ["discard"] : []),
        ];
  for (const mode of costs) {
    const step = branch.steps[0],
      hand = branch.players[0].hand;
    if (step?.kind !== "effect" || step.key !== boss || step.mode !== mode)
      return unknown;
    const pick = legal(branch).find(
      (m) =>
        m.kind === "pick" &&
        (mode !== "discard" ||
          !missing(
            hand.filter((_, i) => i !== m.value),
            held,
          ).length),
    );
    if (!pick) return unknown;
    branch = apply(branch, pick);
  }
  return boss === 5002 || (p.personaSet && boss===5005) ? "attack" : "hit";
}

type Outcome = {
  seed: number;
  opening: number[];
  pieces: boolean;
  start: boolean;
  reason: string;
  unknown: boolean;
};
function absent(p: Player, pieces: Piece[]) {
  for (const zone of zones) {
    const [need] = missing(
      pool(p, zone),
      pieces.filter((piece) => piece.zone === zone),
    );
    if (need)
      return (
        "Missing " +
        need.keys.map((k) => cards[k].name).join(" or ") +
        " · " +
        zone
      );
  }
  return "";
}

export function trial(deck: Deck, settings: Settings, seed: number): Outcome {
  let s = start(deck.team, seed, settings.first, [deck, builtins[0]]);
  for(const p of s.players) p.eligibilitySet = p.chainSet = p.supportSet = p.personaSet = p.roundTwo = p.approvedSet = true;
  s.redrawSeat = 0;
  s = apply(s, nextDecision(s, settings)!);
  const opening = s.players[0].hand.map((c) => c.key);
  let pieces = false,
    reason = "";
  const finish = (why: string): Outcome => ({
    seed,
    opening,
    pieces,
    start: accepted.includes(why),
    reason: why,
    unknown: why === unknown,
  });
  if (!settings.deadline) {
    reason = absent(s.players[0], settings.pieces);
    pieces = !reason;
    return finish(reason || (settings.boss ? "Before attack" : "found"));
  }
  for (let i = 0; i < 180; i++) {
    if (s.phase === "over") return finish("Match ended before deadline");
    if (
      !s.steps.length &&
      s.active === 0 &&
      ["main", "battle"].includes(s.phase)
    ) {
      const p = s.players[0],
        ownTurn = Math.ceil(s.turn / 2);
      const gap = absent(p, settings.pieces);
      if (!gap) {
        pieces = true;
        if (!settings.boss) return finish("found");
        if (s.phase === "battle") {
          reason = readiness(s, settings);
          if (accepted.includes(reason) || reason === unknown)
            return finish(reason);
        }
      } else if (!pieces) reason = gap;
      if (
        ownTurn >= settings.deadline &&
        (s.phase === "battle" ||
          (s.phase === "main" &&
            s.turn === 1 &&
            nextDecision(s, settings)?.kind === "end"))
      )
        return finish(reason || "Attack window unavailable");
    }
    const move = nextDecision(s, settings);
    if (!move) break;
    s = apply(s, move);
  }
  return finish(unknown);
}

export type Report = {
  pieces: number;
  start: number;
  conditional: number;
  evaluated: number;
  skipped: number;
  reasons: Record<string, number>;
  success?: Outcome;
  failure?: Outcome;
};
function summarize(report: Report, outcome: Outcome, checkStart: boolean) {
  if (outcome.unknown) {
    report.skipped++;
    return;
  }
  report.evaluated++;
  if (outcome.pieces) report.pieces++;
  if (outcome.start) report.start++;
  if (outcome.reason === "hit") report.conditional++;
  if (checkStart ? outcome.start : outcome.pieces) report.success ??= outcome;
  else {
    report.failure ??= outcome;
    report.reasons[outcome.reason] = (report.reasons[outcome.reason] ?? 0) + 1;
  }
}

// Mix adjacent seeds so nearby trials do not share the shuffle's early
// swaps. Each build starts with exactly the same sequence of seeds.
function trialSeed(value: number) {
  let x = value >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
export async function measure(
  decks: Deck[],
  settings: Settings,
  seed: number,
  n: 100 | 1000,
  signal?: AbortSignal,
  progress?: (n: number) => void,
) {
  const reports = decks.map(
    (): Report => ({
      pieces: 0,
      start: 0,
      conditional: 0,
      evaluated: 0,
      skipped: 0,
      reasons: {},
    }),
  );
  let lastYield = performance.now();
  for (let i = 0; i < n; i++) {
    signal?.throwIfAborted();
    const deal = trialSeed(seed + i);
    for (const [j, deck] of decks.entries()) {
      try {
        summarize(reports[j], trial(deck, settings, deal), !!settings.boss);
      } catch {
        // Custom lists can reach prompts outside this policy. Do not turn
        // an unevaluated branch into a failed opening.
        reports[j].skipped++;
      }
    }
    if (i === n - 1 || performance.now() - lastYield >= 24 || i % 20 === 19) {
      progress?.(i + 1);
      signal?.throwIfAborted();
      await new Promise((resolve) => setTimeout(resolve, 0));
      lastYield = performance.now();
    }
  }
  signal?.throwIfAborted();
  return reports;
}
