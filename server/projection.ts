import {
  actor,
  legal,
  other,
  type Seat,
  type State,
  type Player,
  type Move,
  type Unit,
} from "../src/game";
import {approvedLabel} from "../src/approved";
import type { Card } from "../src/cards";
import type { Step, RideTrigger } from "../src/abilities";

// Explicit fields at each level. Newly added engine metadata must remain local by default.
function fields<T, K extends keyof T>(item: T, ...keys: K[]): Pick<T, K> {
  const result = {} as Pick<T, K>;
  for (const key of keys) if (item[key] !== undefined) result[key] = item[key];
  return result;
}
const card = (c: Card) => fields(c, "key", "id");
function unit(u: Unit): Unit {
  return {
    ...fields(
      u,
      "key",
      "id",
      "rest",
      "bonus",
      "critical",
      "blaze",
      "noDrive",
      "released",
      "singleDrive",
      "extraDrive",
      "eclipse",
      "pearl",
      "backAttack",
      "bottomAtEnd",
      "handAtEnd",
      "sought",
      "generated",
      "frozen",
      "recycle",
      "retireAtEnd",
    ),
    approvedData:u.approvedData && {...fields(u.approvedData,"stood","fromSoul","mandala","columnOnly","personaChosen","guardianBonus"),...(["soul","hand"].includes(u.approvedData.origin)?{origin:u.approvedData.origin}:{})},
    under: u.under?.map(card),
    effects: u.effects?.map((line) =>
      fields(line, "source", "duration", "amount"),
    ),
  };
}
function player(p: Player, side: Seat): Player {
  const mask = (zone: string) => (_: unknown, j: number) => ({
    key: 0,
    id: "hidden-" + side + "-" + zone + "-" + j,
  });
  const oriented = (zone: string) => (c: Card & { up: boolean }, j: number) =>
    side && !c.up
      ? { ...mask(zone)(c, j), up: false }
      : fields(c, "key", "id", "up");
  return {
    ...fields(p, "team", "restore", "divineUsed", "orderPlayed", "roundTwo","approvedSet","personaSet","supportSet","chainSet","eligibilitySet"),
    ...(p.supportTurn ? { supportTurn: fields(p.supportTurn,"vented","dropCalls","powerColumns","lookedTwo") } : {}),
    ...(p.supportSet && p.approvedData?.personaTargetRetired ? {approvedData:{personaTargetRetired:true}} : {}),
    hasStandTriggers: !side && p.hasStandTriggers,
    field: p.field.map((u) => u && unit(u)),
    heart: p.heart && unit(p.heart),
    deck: p.deck.map(mask("deck")),
    hiddenBind: p.hiddenBind?.map(mask("bind")),
    ride: p.ride.map(side ? mask("ride") : card),
    hand: p.hand.map(side ? mask("hand") : card),
    history: p.history.map(({ key }, i) => ({
      key,
      id: "ride-" + side + "-" + i,
    })),
    damage: p.damage.map(oriented("damage")),
    g: p.g.map(oriented("g")),
    bound: p.bound.map(card),
    soul: p.soul.map(card),
    drop: p.drop.map(card),
    mate: p.mate && card(p.mate),
    orders: p.orders.map(card),
    usedSkills: side ? [] : p.usedSkills?.slice(),
  };
}
function prompt(step: RideTrigger, seat: Seat): RideTrigger {
  const src = step.identity;
  const identity = src && {
    ...fields(src, "timing", "initial"),
    id: "prompt",
    card: { key: src.card.key, id: "source" },
    controller: src.controller === seat ? (0 as const) : (1 as const),
  };
  switch (step.kind) {
    case "effect": {
      const seq = step.sequence;
      return {
        ...fields(
          step,
          "kind",
          "key",
          "mode",
          "remaining",
          "optional",
          "announced",
          "persona",
          "review",
        ),
        approved:step.approved&&fields(step.approved,"label","op"),
        identity,
        seat: 0,
        source: step.source && { key: step.source.key, id: "source" },
        sequence: seq && {
          ...fields(seq, "label", "slot"),
          card: { key: seq.card.key, id: "source" },
          used: [],
          ops: [seq.ops[0]],
        },
      };
    }
    case "starter":
      return { kind: "starter", id: step.id, identity, draw: step.draw };
    case "sweep":
      return { ...fields(step, "kind", "slot", "key"), identity };
    case "retire":
      return { ...fields(step, "kind", "slot"), identity };
    case "inspire":
      return { kind: "inspire", identity };
  }
}
function decision(step: Step, seat: Seat): Step {
  switch (step.kind) {
    case "priority":
      return {
        ...fields(step, "kind", "timing"),
        seat: 0,
        options: step.options.map((o) => prompt(o, seat)),
      };
    case "legion":
    case "vortex":
      return fields(step, "kind", "remaining");
    case "call":
      return { kind: "call", key: step.key, copy: "selected", powered: step.powered };
    case "soul":
      return fields(step, "kind", "effect", "remaining");
    case "find":
      return fields(step, "kind", "search");
    case "material":
      return { ...fields(step, "kind", "search"), keys: step.keys.slice() };
    default:
      return prompt(step, seat);
  }
}

// Pair legal server commands with presentation-only choices. Sorting and
// reindexing removes deck positions even from an authorized search prompt.
function choices(s: State, display?: Player) {
  const moves = legal(s),
    step = s.steps[0],
    deck = s.players[actor(s)].deck;
  if (step?.kind === "effect" && step.mode === "library") {
    const picks = moves
      .filter((m) => m.kind === "pick")
      .sort(
        (a, b) =>
          deck[a.value].key - deck[b.value].key ||
          deck[a.value].id.localeCompare(deck[b.value].id),
      );
    return [...picks, ...moves.filter((m) => m.kind !== "pick")].map(
      (move, value) => {
        if (move.kind !== "pick") return { move, view: move };
        if (display) display.deck[value].key = deck[move.value].key;
        return { move, view: { kind: "pick" as const, value } };
      },
    );
  }
  if(step?.kind==="effect"&&step.approved&&step.mode==="search02")
    moves.sort((a,b)=>(a.kind==="pick"?a.value:Infinity)-(b.kind==="pick"?b.value:Infinity))
  return moves.map((move, i) => ({
    move,
    view:
      move.kind === "pick" && move.copy ? { ...move, copy: "pick-" + i } : move,
  }));
}
export function command(s: State, m: Move): Move {
  if (m.kind !== "pick") return m;
  const option = choices(s).find(
    ({ view }) => JSON.stringify(view) === JSON.stringify(m),
  );
  if (!option) throw Error("Invalid choice");
  return option.move;
}
export function project(s: State, seat: Seat) {
  const mine = actor(s) === seat && s.phase !== "over";
  const flip = (id: Seat): Seat => (id === seat ? 0 : 1);
  const a = s.attack,
    step = s.steps[0];
  const state: State = {
    ...fields(
      s,
      "format",
      "turn",
      "phase",
      "legacyQueue",
      "finishTurn",
      "rideLocked",
      "resumeRide",
      "openingGrade",
      "effectDone",
      "secondary",
      "reason",
    ),
    players: [player(s.players[seat], 0), player(s.players[other(seat)], 1)],
    active: flip(s.active),
    redrawSeat: s.redrawSeat === undefined ? undefined : flip(s.redrawSeat),
    winner: s.winner === undefined ? undefined : flip(s.winner),
    seed: 0,
    log: [],
    battles: [],
    skillCues: s.skillCues?.map((cue) => ({
      ...fields(cue, "seq", "slot", "kind", "departed"),
      seat: flip(cue.seat),
      key: cue.slot < 0 ? null : cue.key,
    })),
    check: s.check && card(s.check),
    attack: a && {
      ...fields(
        a,
        "fixedGuards",
        "threshold",
        "attackBonus",
        "shadeBoost",
        "driveCall",
        "waitForCall",
        "rush",
        "milk",
        "hagakure",
        "pendingPass",
        "perfectId",
        "from",
        "to",
        "boost",
        "shield",
        "blocked",
        "drive",
        "damage",
      ),
      approvedData:a.approvedData && fields(a.approvedData,"critical","blockG2","noHighGuard","noIntercept","pairGuard","handGuards","soulGuardCount","imperial","bicorn"),
      guards: a.guards.map(card),
      intercepts: a.intercepts?.slice(),
      blitz: a.blitz && fields(a.blitz, "id", "index"),
      shieldBonuses:
        a.shieldBonuses &&
        Object.fromEntries(
          a.guards.map((c) => [c.id, a.shieldBonuses![c.id] ?? 0]),
        ),
    },
    steps: !step
      ? []
      : mine
        ? [decision(step, seat)]
        : [{ kind: "priority", seat: 1, options: [] }],
  };
  const p = state.players[0];
  if (mine && step?.kind === "effect" && step.mode === "peek" && p.deck.length)
    p.deck.at(-1)!.key = s.players[seat].deck.at(-1)!.key;
  if (mine && step?.kind === "effect" && (step.review === "mochaPick" || step.review === "insightOrder"))
    for (let j = 1; j <= Math.min(2, p.deck.length); j++)
      p.deck.at(-j)!.key = s.players[seat].deck.at(-j)!.key;
  const moves=mine ? choices(s,p).map(opt=>opt.view) : [];
  const shown=state.steps[0]
  if(mine && step?.kind==="effect"&&step.approved&&step.mode==="option"&&shown?.kind==="effect"&&shown.approved){
    shown.approved.labels=Object.fromEntries(moves.filter(m=>m.kind==="pick").map(m=>[m.value,approvedLabel(step,m.value,s.players[seat])]))
  }
  return {state,moves};
}
