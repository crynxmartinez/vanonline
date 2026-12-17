import { drawEffect } from "./effect-draw";
import { approvedActivate, approvedHook, approvedMoves, approvedResolve, beginSupportAction, endSupportAction, supportPlacement } from "./approved";
import {approvedGuard, approvedBeforePass, approvedClose, approvedIntercept, approvedGuardLegal, approvedPassLegal, approvedDeclare, approvedGuardStart} from "./approved-passive";
import { windowStart, windowEnd, trackSteps } from "./timing";
import { recordSkills, type SkillCue } from "./skill-events";
import { checkDeck, gList, type Deck } from "./workshop";
import {
  advancedChoices,
  exerciseBoard,
  returnStride,
  payGuard,
  strideMoves,
  type AdvancedMove,
  type GCard,
} from "./advanced";
import {
  retire,
  event,
  resolveEffect,
  onHit,
  canFlip,
  returnToDeck,
} from "./bt01";
import { isOrder } from "./cards";
import {
  interceptShield,
  strikeBonus,
  grant,
  compareBattle,
  power,
  offense,
  defense,
  support,
  sisterBonus,
  type Resolution,
  type PowerLine,
} from "./battle";
export { power, offense, defense, support };
import {
  skills,
  searchCopies,
  pendingMoves,
  faceUp,
  queuePlacement,
  stepTitle,
  allies,
  materials,
  type Step,
} from "./abilities";
import {
  info,
  skillsFor,
  cards,
  number,
  packs,
  rules,
  validate,
  type Activation,
  type Team,
  type Card,
} from "./cards";
import * as extra from "./expansions";
import {reviewAttack, reviewClose, reviewHit,reviewDrive,reviewMain,resolveReview} from "./review-effects";
import { restrained } from "./expansion-power";
import { prepareBt02 } from "./bt02-practice";
import {
  revealTop,
  mainSkills,
  activate,
  attacking02,
  hit02,
  drive02,
  resolve02,
  soulGrowth,
} from "./bt02";
export type Seat = 0 | 1;
export const names = ["Raphael", "Rin"];
export const other = (i: Seat): Seat => (i === 0 ? 1 : 0);
export type Unit = Card & {
  approvedData?:Record<string,any>;
  released?: boolean;
  singleDrive?: boolean;
  extraDrive?: boolean;
  eclipse?: number;
  pearl?: number;
  backAttack?: boolean;
  bottomAtEnd?: boolean;
  handAtEnd?: boolean;
  rest: boolean;
  bonus: number;
  effects?: PowerLine[];
  critical: number;
  under?: Card[];
  blaze: boolean;
  sought?: boolean;
  generated?: boolean;
  noDrive: boolean;
  frozen?: boolean;
  recycle?: boolean;
  retireAtEnd?: boolean;
};
export type Player = {
  roundTwo?: boolean;
  approvedSet?: boolean;
  personaSet?: boolean;
  supportSet?: boolean;
  chainSet?: boolean;
  eligibilitySet?: boolean;
  supportTurn?: {
    looked?: number;
    lookedTwo?: boolean;
    vented?: number;
    dropCalls?: number;
    personaDropCall?: boolean;
    personaZeroCall?: boolean;
    personaStood?: string[];
    personaRetires?: number;
    opponentSoul?: boolean;
    tripleCost?: boolean;
    powerColumns?: number;
  };
  approvedData?:Record<string,any>;
  restore?: boolean;
  hiddenBind?: Card[];
  usedSkills?: string[];
  bound: Card[];
  divineUsed?: boolean;
  team: Team;
  hasStandTriggers: boolean;
  field: (Unit | null)[];
  deck: Card[];
  ride: Card[];
  history: Card[];
  hand: Card[];
  soul: Card[];
  damage: (Card & { up: boolean })[];
  drop: Card[];
  g: GCard[];
  heart?: Unit;
  mate?: Card;
  orders: Card[];
  orderPlayed?: boolean;
};
type Attack = {
  approvedData?:Record<string,any>;
  fixedGuards?: number;
  shieldBonuses?: Record<string, number>;
  threshold?: boolean;
  attackBonus?: number;
  shadeBoost?: boolean;
  driveCall?: number;
  waitForCall?: boolean;
  rush?: boolean;
  milk?: boolean;
  hagakure?: number;
  pendingPass?: boolean;
  perfectId?: string;
  intercepts?: string[];
  blitz?: { id: string; index: number };
  from: number;
  to: number;
  boost: boolean;
  guards: Card[];
  shield: number;
  blocked: boolean;
  drive: number;
  damage: number;
};
type Phase =
  | "stride"
  | "opening"
  | "redraw"
  | "ride"
  | "main"
  | "battle"
  | "guard"
  | "drive"
  | "damage"
  | "over";
export type State = {
  players: [Player, Player];
  active: Seat;
  turn: number;
  phase: Phase;
  seed: number;
  attack?: Attack;
  battles?: Resolution[];
  check?: Card;
  steps: Step[];
  legacyQueue?: boolean;
  abilityCount?: number;
  skillCues?: SkillCue[];
  exercise?: number;
  readonly format: typeof rules.version;
  finishTurn?: boolean;
  rideLocked?: boolean;
  resumeRide?: boolean;
  redrawSeat?: Seat;
  openingGrade: number;
  effectDone?: boolean;
  secondary: boolean;
  winner?: Seat;
  reason?: string;
  log: string[];
};
export type SkillMove = {
  kind: "skill";
  effect: Activation;
  slot: number;
  target: number;
  payment: number[];
  soul?: string[];
};
export type Move =
  | AdvancedMove
  | { kind: "first"; seat: Seat }
  | { kind: "skip" | "drawTrigger" }
  | { kind: "pick"; value: number; copy?: string }
  | { kind: "redraw"; ids: string[] }
  | { kind: "ride" | "handRide" | "guard"; id: string }
  | { kind: "main" | "battle" | "end" | "pass" | "reveal" | "collect" }
  | { kind: "deploy"; id: string; slot: number }
  | {
      kind: "swap" | "intercept" | "power" | "critical" | "stand" | "heal";
      slot: number;
    }
  | SkillMove
  | { kind: "strike"; from: number; to: number; boost: boolean }
  | { kind: "sentinel"; id: string; discard: string };

export const actor = (s: State) =>
  s.phase === "redraw"
    ? (s.redrawSeat ?? 0)
    : s.steps.length
      ? s.steps[0].kind === "effect"
        ? s.steps[0].seat
        : s.steps[0].kind === "priority"
          ? (s.steps[0].seat ?? s.active)
          : s.active
      : s.phase === "guard" || s.phase === "damage"
        ? other(s.active)
        : s.active;
export const ready = (c: Card): Unit => ({
  key: c.key,
  id: c.id,
  rest: false,
  bonus: 0,
  critical: 1,

  blaze: false,
  noDrive: false,
});
export function shuffle(cards: Card[], seed: number) {
  for (let i = cards.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return seed;
}
function player(team: Team, seed: number, list?: Deck, seat?: Seat): Player {
  if (list) {
    checkDeck(list);
    team = list.team;
  }
  const pack = list ?? packs[team],
    g = list ? gList(list) : [];
  if (!list) validate(team, pack, g);
  const tag = seat === undefined ? team[0] : "S" + seat + "-";
  const deck = pack.units.flatMap(([key, count]) =>
    Array.from({ length: count }, (_, i) => ({ key, id: tag + key + "-" + i })),
  );
  shuffle(deck, seed);
  const [persona, ...ride] = pack.ride.map((key) => ({
    key,
    id: tag + "r" + key,
  }));
  return {
    team,
    hasStandTriggers: pack.units.some(
      ([key]) => info({ key }).trigger === "Stand",
    ),
    bound: [],
    deck,
    ride,
    history: [persona],
    hand: deck.splice(0, 5),
    field: [null, ready(persona), null, null, null, null],
    soul: [],
    damage: [],
    drop: [],
    g: g.map(({ key }, i) => ({ key, id: tag + "g" + i, up: false })),
    orders: [],
  };
}
export function start(
  team: Team,
  seed: number,
  first: Seat = (seed % 2) as Seat,
  lists?: [Deck, Deck],
): State {
  return {
    players: [
      player(team, seed, lists?.[0], lists ? 0 : undefined),
      player(
        team === "Kagero" ? "Royal Paladin" : "Kagero",
        seed ^ 0x413b,
        lists?.[1],
        lists ? 1 : undefined,
      ),
    ],
    format: rules.version,
    turn: 1,
    active: first,
    seed,
    phase: "redraw",
    openingGrade: 0,
    steps: [],
    secondary: false,
    log: [names[first] + " opens the match."],
  };
}
export function practice(key: number, seed: number) {
  if (!cards[key]) throw Error("Invalid practice card");
  const team =
    cards[key].nation === "Dragon Empire" ? "Kagero" : "Royal Paladin";
  const s = exerciseBoard(start(team, seed, 0), key, ready);
  if (key >= 2001) prepareBt02(s, key, ready);
  return s;
}
export function opening(team: Team, seed: number, lists?: [Deck, Deck]) {
  const s = start(team, seed, undefined, lists);
  s.phase = "opening";
  s.log = [];
  for (const p of s.players) {
    p.deck.unshift(...p.hand);
    p.hand = [];
  }
  return s;
}
// Only the server can determine all choices when a browser has a masked board.
export const onlineMoves = new WeakMap<State, Move[]>();
function lethalCheck(s: State) {
  return s.phase === "damage" && s.check && info(s.check).trigger !== "Heal" &&
    s.players[actor(s)].damage.length >= 5;
}
export function legal(s: State): Move[] {
  return availableMoves(s, false);
}
function availableMoves(s: State, replayBonus: boolean): Move[] {
  const supplied = onlineMoves.get(s);
  if (supplied) return supplied;
  const id = actor(s),
    p = s.players[id],
    q = s.players[other(id)],
    moves: Move[] = [];
  const grade = info(p.field[1]!).grade;
  if (s.phase === "over") return [];
  if (s.steps.length) return pendingMoves(s, s.steps[0]);
  if(!p.approvedSet || s.phase!=="guard" || approvedPassLegal(s))advancedChoices(s, p, q, moves);
  switch (s.phase) {
    case "stride":
      return [...strideMoves(s, p, q), { kind: "main" }];
    case "opening":
      return [
        { kind: "first", seat: 0 },
        { kind: "first", seat: 1 },
      ];
    case "redraw":
      return [{ kind: "redraw", ids: [] }];
    case "ride":
      if (s.rideLocked) return [{ kind: "main" }];
      for (const c of p.hand) {
        if (p.ride.some((r) => info(r).grade === grade + 1))
          moves.push({ kind: "ride", id: c.id });
        if (!isOrder(c) && [grade, grade + 1].includes(info(c).grade))
          moves.push({ kind: "handRide", id: c.id });
      }
      return [...moves, { kind: "main" }];
    case "main":
      for (const c of p.hand)
        if (!isOrder(c) && info(c).grade <= grade)
          for (const slot of [0, 2, 3, 4, 5])
            moves.push({ kind: "deploy", id: c.id, slot });
      for (const slot of [0, 2])
        if (p.field[slot] || p.field[slot + 3])
          moves.push({ kind: "swap", slot });
      skills(p, moves,q);
      if(p.approvedSet) approvedMoves(s,moves);
      else {mainSkills(p, q, moves); extra.mainChoices(p, q, moves);}
      return [...moves, s.turn === 1 ? { kind: "end" } : { kind: "battle" }];
    case "battle":
      p.field.slice(0, 3).forEach((u, from) => {
        if (!u || u.rest || restrained(p, from)) return;
        for (const to of [
          1,
          0,
          2,
          ...(u.backAttack ? u.approvedData?.columnOnly?[from+3]:[3, 4, 5] : u.key === 23 ? [from + 3] : []),
        ])
          if (q.field[to] && (to===1 || !u.approvedData?.personaOnly)) {
            moves.push({ kind: "strike", from, to, boost: false });
            if (!p.field[from + 3]?.rest && support(s, from))
              moves.push({ kind: "strike", from, to, boost: true });
          }
      });
      return [...moves, { kind: "end" }];
    case "guard":
      {
        for (const c of p.hand) {
          const attacking = q.field[s.attack!.from]!;
          if(p.approvedSet && !approvedGuardLegal(s,c)) continue;
          if (
            !p.approvedSet && attacking.key === 2017 &&
            info(attacking).nation === info(q.field[1]!).nation &&
            info(c).grade === 0
          )
            continue;
          if (!isOrder(c)) moves.push({ kind: "guard", id: c.id });
          if (
            info(c).sentinel &&
            info(c).nation === info(p.field[s.attack!.to]!).nation &&
            !s.attack!.blocked
          )
            for (const d of p.hand)
              if (d.id !== c.id && (p.approvedSet ? approvedGuardLegal(s,c,d) : info(d).nation === info(c).nation))
                moves.push({ kind: "sentinel", id: c.id, discard: d.id });
        }
        for (const slot of (p.approvedSet ? allies : [0,2])) {
          if(p.approvedSet){ if(!s.attack?.approvedData?.noIntercept && approvedIntercept(s,slot))moves.push({kind:"intercept",slot}); continue; }
          const u = p.field[slot];
          if (
            q.field[1]?.key !== 2006 &&
            q.field[s.attack!.from]?.key !== 6008 &&
            u &&
            slot !== s.attack!.to &&
            info(u).grade === 2
          )
            moves.push({ kind: "intercept", slot });
        }
      }
      return p.approvedSet && !approvedPassLegal(s) ? moves : [...moves, { kind: "pass" }];
    case "damage":
    case "drive": {
      if (!s.check) return [{ kind: "reveal" }];
      // Still reveal and collect the card, but a sixth non-Heal cannot save this player.
      if (!replayBonus && lethalCheck(s)) return [{ kind: "collect" }];
      const trigger = info(s.check).trigger;
      if (trigger === "Front") return [{ kind: "collect" }];
      if (trigger && !s.secondary)
        p.field.forEach((v, slot) => {
          if (v) moves.push({ kind: "power", slot });
        });
      if (!s.effectDone) {
        if (trigger === "Critical")
          p.field.forEach((v, slot) => {
            if (v) moves.push({ kind: "critical", slot });
          });
        else if (trigger === "Stand")
          p.field.forEach((v, slot) => {
            if (v && (!p.approvedSet || slot!==1 && v.rest)) moves.push({ kind: "stand", slot });
          });
        else if (trigger === "Heal" && p.damage.length >= q.damage.length)
          p.damage.forEach((_, slot) => moves.push({ kind: "heal", slot }));
        else if (trigger === "Draw") moves.push({ kind: "drawTrigger" });
      }
      return moves.length ? moves : [{ kind: "collect" }];
    }
  }
}
function win(s: State, winner: Seat, reason: string) {
  s.phase = "over";
  s.winner = winner;
  s.reason = reason;
  s.log.push(names[winner] + " wins. " + reason);
}
function draw(s: State, id: Seat) {
  const p = s.players[id];
  drawEffect(p);
}
function begin(s: State) {
  s.phase = "ride";
  const p = s.players[s.active];
  s.openingGrade = info(p.field[1]!).grade;
  for (const player of s.players) {
    player.orderPlayed = false;
    player.usedSkills = [];
  }
  p.field = p.field.map((v) =>
    v
      ? {
          ...ready(v),
          rest: !!v.frozen && v.rest,
          under: v.under,
          sought: v.sought,
        }
      : null,
  );
  if (p.deck.length) p.hand.push(p.deck.pop()!);
  if(p.approvedSet)approvedHook(s,"rideStart",s.active,1,p.field[1]!);
  else extra.startRide(s);
  s.log.push("Turn " + s.turn + " · " + names[s.active] + " stands and draws.");
}
function afterRide(s: State, p: Player) {
  if (strideMoves(s, p, s.players[1 - s.active]).length) s.phase = "stride";
  else main(s, p);
}
function main(s: State, p: Player) {
  s.phase = "main";
  if(p.approvedSet)approvedHook(s,"main",s.active,1,p.field[1]!);
  else extra.startMain(s);
  const key = p.field[1]!.key;
  if (((!p.roundTwo && key === 6) || !p.approvedSet && key === 28) && p.deck.length) {
    p.soul.push(p.deck.pop()!);
    s.log.push(cards[key].name + " · Essence 1.");
    if (key === 6 && p.deck.length) s.steps.push(event(s.active, key, "peek"));
    if (key === 28 && p.damage.some((d) => !d.up))
      s.steps.push(event(s.active, key, "counter"));
  }
  if ((p.approvedSet ? [9,13] : [9, 13, 36, 2011, 2021]).includes(key) && p.deck.length) {
    p.soul.push(p.deck.pop()!);
    if(p.approvedSet)approvedHook(s,"essence",s.active,-1,p.soul.at(-1)!);
    if(p.personaSet && key===9){s.log.push("Lohengrin - Essence 1.");return;}
    if(p.personaSet && key===13 && p.damage.length===5 && p.damage.some(d=>!d.up))
      s.steps.push({...event(s.active,13,"counter"),source:{key,id:p.field[1]!.id},review:"refund"});
    const amount=p.roundTwo && (key===9 || key===13) ? 5 : 2;
    grant(p.field[1]!, amount, p.field[1]!, "Essence 1");
    s.log.push(
      info(p.field[1]!).name + " · Essence 1 · Power +"+amount+",000 until end of turn.",
    );
  }
}
function close(s: State) {
  const a = s.attack!;
  const defender = s.players[other(s.active)];
  if(s.players[s.active].roundTwo) reviewClose(s);
  if (a.rush) {
    const p = s.players[s.active];
    returnToDeck(p, a.from);
    s.seed = shuffle(p.deck, s.seed);
    s.log.push("Returned the attacking Ally and shuffled.");
  }
  if(defender.approvedSet){approvedHook(s,"close",s.active,a.from,s.players[s.active].field[a.from]??{key:0,id:""});approvedClose(s)} else {
  for (const c of a.guards) extra.afterGuard(s, c);
  for (const c of a.guards)
    if (info(c).mechanic === "guardian") defender.g.push({ ...c, up: true });
    else if (c.key === 73 || c.key === 76 || c.key === 2078) {
      defender.soul.push(c);
      s.log.push(info(c).name + " moved to Soul.");
    } else defender.drop.push(c);
  }
  s.attack = undefined;
  s.phase = "battle";
}
function settle(s: State) {
  const a = s.attack!,
    p = s.players[s.active],
    q = s.players[other(s.active)];
  const c = compareBattle(s),
    stopped = c.blocked || c.attack < c.defense;
  (s.battles ??= []).push({
    ...c,
    seat: s.active,
    turn: s.turn,
    logIndex: s.log.length,
    outcome: c.blocked
      ? "Perfect guard"
      : stopped
        ? "Blocked"
        : a.to === 1
          ? "Hit"
          : "Ally retired",
    stood: !stopped && a.to !== 1 && p.field[a.from]!.blaze,
  });
  if (stopped) {
    if(p.approvedSet)approvedHook(s,"miss",s.active,a.from,p.field[a.from]!);
    else extra.onResult(s, false);
    s.log.push("Attack stopped.");
    close(s);
    return;
  }
  const u = p.field[a.from]!;
  const hitWindow = windowStart(s);
  if(!p.approvedSet)onHit(s);
  if(p.roundTwo) reviewHit(s);
  if(p.approvedSet)approvedHook(s,"hit",s.active,a.from,u);
  else { hit02(s); extra.onResult(s, true); }
  if (((!p.roundTwo && u.key === 9) || !p.approvedSet && u.key === 36) && p.soul.length >= 8 && canFlip(p, 5))
    s.steps.push({
      kind: "sweep",
      slot: a.from,
      ...(u.key === 36 ? { key: 36 } : {}),
    });
  windowEnd(s, hitWindow, "On hit", u);
  if (a.to === 1) {
    a.damage = c.critical;
    s.phase = "damage";
    s.log.push("Hit · " + a.damage + " damage to check.");
    return;
  }
  s.log.push(retire(s, q, a.to, true) + " retired.");
  if (u.blaze) {
    u.rest = false;

    s.log.push("Dragonic Overlord · Stand after hitting an Ally.");
  }
  close(s);
}
function collect(s: State) {
  const id = actor(s),
    p = s.players[id],
    a = s.attack!,
    c = s.check!;
  if (info(c).trigger === "Front" && !lethalCheck(s))
    for (const u of p.field.slice(0, 3))
      if (u) grant(u, rules.trigger, c, "Front trigger");
  s.check = undefined;
  s.secondary = false;
  s.effectDone = false;
  if (s.phase === "drive") {
    if (a.driveCall !== undefined) {
      place(s, p, c, a.driveCall,"deck");
      if(p.approvedSet && p.field[1]?.key===2009 && p.field[a.driveCall]?.id===c.id){grant(p.field[a.driveCall]!,5,p.field[1]!,"Drive call");if(p.personaSet)approvedHook(s,"seifried",s.active,1,p.field[1]!)}
      delete a.driveCall;
    } else p.hand.push(c);
    a.drive--;
    if (!a.drive) {
      if (s.steps.length) a.waitForCall = true;
      else settle(s);
    }
  } else {
    p.damage.push({ ...c, up: true });
    a.damage--;
    s.log.push(names[id] + " · " + p.damage.length + "/6 damage.");
    if (p.damage.length >= 6) win(s, s.active, "Six damage.");
    else if (!a.damage) close(s);
  }
}
function mulligan(s: State, id: Seat, ids: string[]) {
  const p = s.players[id];
  const returned = p.hand.filter((c) => ids.includes(c.id));
  p.hand = p.hand.filter((c) => !ids.includes(c.id));
  if (returned.length) {
    p.hand.push(...p.deck.splice(0, returned.length));
    p.deck.push(...returned);
    s.seed = shuffle(p.deck, s.seed + 42);
  }
}
export function place(s: State, p: Player, c: Card, slot: number, origin="deck",normal=false) {
  if (p.field[slot])
    s.log.push(retire(s, p, slot,true) + " retired on replacement.");
  p.field[slot] = ready(c);
  if(p.approvedSet)p.field[slot]!.approvedData={origin,fromSoul:origin==="soul",normal};
  supportPlacement(s,p,slot,origin);
  s.log.push(names[s.active] + " called " + info(c).name + ".");
  const prior = windowStart(s);
  if(!p.approvedSet || p===s.players[s.active]) queuePlacement(s, slot);
  if(p.approvedSet)approvedHook(s,"placement",s.players[0]===p?0:1,slot,p.field[slot]!);
  else extra.placement(s, slot);
  windowEnd(s, prior, "On call", c);
}
export function isPersonaRide(prev: Card, next: Card, fromHand: boolean) {
  return (
    fromHand &&
    info(prev).personaRide &&
    info(next).personaRide &&
    info(prev).name === info(next).name
  );
}
export function ride(s: State, p: Player, c: Card, fromHand = false) {
  const prev = p.field[1]!;
  if (p.mate) {
    p.soul.push(p.mate);
    p.mate = undefined;
  }
  p.soul.push(prev);
  p.field[1] = ready(c);
  if(p.approvedSet)p.field[1]!.approvedData={origin:fromHand?"hand":"ride"};
  if (isPersonaRide(prev, c, fromHand)) {
    draw(s, s.active);
    s.log.push("Persona Ride · draw 1.");
  }
  if (info(prev).mechanic === "partner" && info(c).grade === 3) {
    grant(p.field[1]!, 5, prev, "Break Ride");
    s.log.push("Break Ride · +5K.");
  }
  p.history.push(c);
  s.log.push(names[s.active] + " rode " + info(c).name + ".");
  const prior = windowStart(s);
  if(!p.approvedSet || p===s.players[s.active])queuePlacement(s, 1, prev);
  if(p.approvedSet)approvedHook(s,"placement",s.players[0]===p?0:1,1,p.field[1]!,prev);
  else extra.placement(s, 1, prev);
  windowEnd(s, prior, "On ride", c);
}
function useSkill(s: State, p: Player, q: Player, m: SkillMove) {
  if (s.steps.length) s.steps.shift();
  const u = p.field[m.slot]!;
  for (const i of m.payment) p.damage[i].up = false;
  if (m.payment.length) s.log.push("COST · Flip " + m.payment.length + ".");
  if (m.soul?.length) s.log.push("COST · Vent " + m.soul.length + ".");
  const source =
    m.slot === -2 ? p.drop[m.target] : m.slot === -1 ? p.hand[m.target] : u;
  s.log.push(
    names[s.active] + " used " + info(source).name + " · " + m.effect + ".",
  );
  if(m.effect==="approved")return approvedActivate(s,m,source);
  const rows=skillsFor(source,!!p.roundTwo,!!p.approvedSet,!!p.personaSet,!!p.supportSet);
  const spec = rows.find(
    (a) => a.timing === "ACT" && a.effect === (m.effect==="bladeCall"?"recruit":m.effect),
  );
  if (spec?.limit === "copy-turn")
    (p.usedSkills ??= []).push(source.id + "/" + spec.id);
  if(p.roundTwo && reviewMain(s,m,u)) return;
  switch (m.effect) {
    case "activate":
      if (source.key >= 3000) extra.activateExpansion(s, p, source, m.slot);
      else activate(s, p, source, m.slot);
      break;
    case "mill":
      p.soul.push({ key: u.key, id: u.id });
      p.field[m.slot] = null;
      for (let j = 0; j < 3 && p.deck.length; j++) p.drop.push(p.deck.pop()!);
      break;
    case "revive":
      ride(s, p, p.drop.splice(m.target, 1)[0]);
      break;
    case "rally":
      grant(u, 3, u, "Rally");
      break;
    case "cycle":
      u.rest = true;
      p.drop.push(...p.hand.splice(m.target, 1));
      s.log.push(
        "COST · Rest and discard " + info(p.drop.at(-1)!).name + " to draw.",
      );
      draw(s, s.active);
      break;
    case "ignite":
      grant(u, 5, u, "Ignite");
      u.blaze = true;
      break;
    case "focus":
    case "fury":
      grant(u, m.effect === "focus" ? 5 : 3, u, m.effect);
      u.critical++;
      break;
    case "restore":
      for (const id of m.soul!)
        p.drop.push(
          ...p.soul.splice(
            p.soul.findIndex((c) => c.id === id),
            1,
          ),
        );
      p.damage.forEach((d) => (d.up = true));
      s.log.push("Counter Flip all.");
      break;
    case "vortex":
    case "sweep":
      s.steps.unshift({ kind: "soul", effect: m.effect, remaining: 8 });
      break;
    case "retire":
      if (m.target >= 0) s.log.push(retire(s, q, m.target) + " retired.");
      break;
    case "ascend":
      s.steps.unshift({
        kind: "material",
        keys: materials(u.key),
        search: u.key === 12 ? "bladeRide" : "alephRide",
      });
      break;
    case "exchange":
    case "search":
    case "scout":
    case "recruit":
      if (m.effect === "exchange") p.deck.push(...p.hand.splice(m.target, 1));
      if (m.effect === "search") retire(s, p, m.slot);
      if (m.effect === "scout") {
        u.rest = true;
        s.log.push("COST · Rest " + info(u).name + ".");
      }
      s.steps.unshift({ kind: "find", search: m.effect });
      break;
  }
}
function resolveStep(
  s: State,
  p: Player,
  q: Player,
  value?: number,
  selected?: string,
) {
  const step = s.steps.shift()!;
  const i = value!;
  if(step.kind==="effect" && step.approved)return approvedResolve(s,step,value,selected);
  if(step.kind==="effect" && step.review)return resolveReview(s,step,value);
  if(step.kind==="starter" && step.draw && value===undefined){draw(s,s.active);s.log.push("Starter · Draw 1.");return;}
  if (step.kind === "effect" && step.sequence)
    return extra.resolveExpansion(s, step, value);
  if (step.kind === "effect" && step.source)
    return resolve02(s, step, value, selected);
  if (step.kind === "effect") return resolveEffect(s, step, value, shuffle);
  if (value === undefined && step.kind !== "find") {
    s.log.push(names[s.active] + " declined · " + stepTitle(step) + ".");
    return;
  }
  switch (step.kind) {
    case "priority": {
      const first = step.options.splice(i, 1)[0];
      if (step.options.length > 1) s.steps.unshift(step);
      else s.steps.unshift(...step.options);
      s.steps.unshift(first);
      break;
    }
    case "inspire":
      grant(p.field[i]!, 2, p.field[1]!, "Ride skill");
      s.log.push(info(p.field[i]!).name + " gains +2K from the ride skill.");
      break;
    case "legion":
      p.deck.push(...p.drop.splice(i, 1));
      if (--step.remaining) s.steps.unshift(step);
      else {
        const mate = p.deck.findIndex((c) => c.key === 21);
        if (mate >= 0) p.mate = p.deck.splice(mate, 1)[0];
        s.seed = shuffle(p.deck, s.seed);
        s.log.push(p.mate ? "Legion formed with Gallatin." : "No mate found.");
      }
      break;
    case "starter":
      place(
        s,
        p,
        p.soul.splice(
          p.soul.findIndex((c) => c.id === step.id),
          1,
        )[0],
        i,"soul",
      );
      break;
    case "find": {
      const copy = selected ?? searchCopies(p, i)[0];
      if (
        value !== undefined &&
        (step.search === "scout" || step.search === "recruit" || step.search==="bladeCall" || step.search==="gancelot")
      ) {
        s.steps.unshift({ kind: "call", key: i, copy,...(step.search==="gancelot"?{gancelot:true}:{}),...(p.personaSet && (step.search==="bladeCall"||step.search==="recruit")?{alfred:true}:{}),...(step.search==="bladeCall"?{powered:true}:{}) });
        break;
      }
      if (value !== undefined) {
        const c = p.deck.splice(
          p.deck.findIndex((v) => v.id === copy),
          1,
        )[0];
        if (step.search === "search" || step.search === "exchange") {
          p.hand.push(c);
          s.log.push("Revealed " + info(c).name + " and added it to hand.");
        } else {
          ride(s,p,c);
          if(step.origin && step.search==="bladeRide")grant(p.field[1]!,3,step.origin,"Ride");
        }
      } else s.log.push("Search ended without taking a card.");
      s.seed = shuffle(p.deck, s.seed);
      break;
    }
    case "call": {
      const c = p.deck.splice(
        p.deck.findIndex((v) => v.id === step.copy),
        1,
      )[0];
      const filled=step.alfred && !p.field[i] && allies.every(j=>i===j||p.field[j]);
      place(s, p, c, i);
      if(filled) s.steps.unshift({...event(s.active,1,"grant"),source:{key:1,id:p.field[1]!.id},review:"filled",used:[i]});
      if(step.powered)grant(p.field[i]!,3,p.field[1]!,"Blaster Blade call");
      s.seed = shuffle(p.deck, s.seed);
      break;
    }
    case "material":
      p.soul.push(p.field[i]!);
      p.field[i] = null;
      step.keys.shift();
      s.steps.unshift(
        step.keys.length ? step : { kind: "find", search: step.search,...(step.origin?{origin:step.origin}:{}) },
      );
      break;
    case "vortex":
      s.log.push(retire(s, q, i) + " retired.");
      if (--step.remaining && allies.some((j) => q.field[j]))
        s.steps.unshift(step);
      break;
    case "soul":
      p.drop.push(...p.soul.splice(i, 1));
      if (step.remaining === 1) s.log.push("COST · Vent 8.");
      if (--step.remaining) s.steps.unshift(step);
      else if (step.effect === "vortex")
        s.steps.unshift({ kind: "vortex", remaining: 3 });
      else for (const j of allies) if (q.field[j]) retire(s, q, j);
      break;
  }
}

export function apply(old: State, m: Move): State {
  return applyMove(old, m, false);
}
// Older recordings include choices after a lethal reveal. Validate those
// choices against the original trigger without offering them in a live match.
export function applyRecorded(old: State, m: Move): State {
  return applyMove(old, m, m.kind !== "collect" && !!lethalCheck(old));
}
function applyMove(old: State, m: Move, replayBonus: boolean): State {
  if (m.kind === "redraw") {
    const ids = m.ids;
    if (
      old.phase !== "redraw" ||
      !Array.isArray(ids) ||
      new Set(ids).size !== ids.length ||
      !ids.every((id) => old.players[actor(old)].hand.some((c) => c.id === id))
    )
      throw Error("Invalid redraw");
  } else if (!availableMoves(old, replayBonus).some((x) => JSON.stringify(x) === JSON.stringify(m)))
    throw Error("Illegal move");
  // Completed comparisons are append-only. Share their rows across replay frames.
  const s: State = structuredClone({ ...old, battles: undefined }),
    id = actor(s),
    p = s.players[id],
    q = s.players[other(id)],
    who = names[id];
  if (old.battles) s.battles = old.battles.slice();
  const take = (cid: string) =>
    p.hand.splice(
      p.hand.findIndex((c) => c.id === cid),
      1,
    )[0];
  const a = s.attack!;
  beginSupportAction(s, p, m);
  switch (m.kind) {
    case "first":
      s.active = m.seat;
      s.phase = "redraw";
      for (const player of s.players) player.hand = player.deck.splice(0, 5);
      s.log.push(who + " chose " + names[m.seat] + " to open.");
      break;
    case "skip":
      resolveStep(s, p, q);
      break;
    case "pick":
      resolveStep(s, p, q, m.value, m.copy);
      break;
    case "redraw":
      mulligan(s, id, m.ids);
      if (s.redrawSeat === 0) {
        s.redrawSeat = 1;
        break;
      }
      if (s.redrawSeat === undefined)
        mulligan(
          s,
          1,
          s.players[1].hand.filter((c) => info(c).grade === 3).map((c) => c.id),
        );
      delete s.redrawSeat;
      begin(s);
      break;
    case "main":
      if (s.phase === "stride") main(s, p);
      else afterRide(s, p);
      break;
    case "stride": {
      for (const cid of m.discard) p.drop.push(take(cid));
      p.heart = p.field[1]!;
      const g = p.g.splice(
        p.g.findIndex((c) => info(c).mechanic === "stride" && !c.up),
        1,
      )[0];
      p.field[1] = ready(g);
      s.log.push(who + " strode into " + info(g).name + ".");
      main(s, p);
      break;
    }
    case "limit":
      p.damage.find((d) => d.id === m.id)!.up = false;
      grant(p.field[1]!, 2, p.field[1]!, "Limit Break");
      s.log.push("Limit Break · Flip 1 · Power +2,000.");
      break;
    case "dress": {
      const base = p.field[m.slot]!;
      p.field[m.slot] = {
        ...ready(take(m.id)),
        rest: base.rest,
        under: [{ key: base.key, id: base.id }],
      };
      s.log.push("overDress resolved.");
      break;
    }
    case "divine": {
      p.divineUsed = true;
      p.bound.push(
        ...p.drop.splice(
          p.drop.findIndex((c) => c.id === m.id),
          1,
        ),
      );
      grant(p.field[1]!, 5, p.field[1]!, "Divine skill");
      s.log.push(
        "Divine Skill · bound " + info(p.bound.at(-1)!).name + " for +5K.",
      );
      break;
    }
    case "generation":
      p.g.find((g) => g.id === m.id)!.up = true;
      p.field[1]!.generated = true;
      grant(p.field[1]!, 5, p.field[1]!, "Generation Break");
      s.log.push("Generation Break · +5K.");
      break;
    case "legion":
      p.field[1]!.sought = true;
      s.steps.push({ kind: "legion", remaining: 4 });
      break;
    case "order":
      p.orderPlayed = true;
      p.orders.push(take(m.id));
      s.log.push(who + " played " + info(p.orders.at(-1)!).name + ".");
      break;
    case "gGuard":
    case "blitz":
      payGuard(p, m, a);
      s.log.push(
        m.kind === "blitz"
          ? "Blitz Order · +5K."
          : "G Guardian · +" + info(a.guards.at(-1)!).guard + "K.",
      );
      break;
    case "ride":
    case "handRide": {
      const prev = p.field[1]!,
        c = take(m.id);
      const next =
        m.kind === "ride"
          ? p.ride.splice(
              p.ride.findIndex((v) => info(v).grade === info(prev).grade + 1),
              1,
            )[0]
          : c;
      if (m.kind === "ride") {
        p.drop.push(c);
        s.log.push(who + " discarded " + info(c).name + " to ride.");
      }
      ride(s, p, next, m.kind === "handRide");
      s.resumeRide = true;
      break;
    }
    case "deploy": {
      place(s, p, take(m.id), m.slot,"hand",true);
      break;
    }
    case "swap": {
      const i = m.slot;
      [p.field[i], p.field[i + 3]] = [p.field[i + 3], p.field[i]];
      break;
    }
    case "skill":
      useSkill(s, p, q, m);
      break;
    case "battle":
      s.phase = "battle";
      break;
    case "strike": {
      const attackWindow = windowStart(s);
      const u = p.field[m.from]!;
      u.rest = true;
      if (m.boost) p.field[m.from + 3]!.rest = true;
      s.attack = {
        from: m.from,
        to: m.to,
        boost: m.boost,
        attackBonus: strikeBonus(s, m.from, m.to),
        drive:
          m.from === 1 && !u.noDrive
            ? u.blaze || u.singleDrive
              ? 1
              : info(u).drive+(u.extraDrive?1:0)
            : 0,
        damage: 0,
        guards: [],
        shield: 0,
        blocked: false,
      };
      if(p.approvedSet){
        if(p.personaSet){
          (u.approvedData??={}).attacked=true;
          delete u.approvedData.personaOnly;
        }
        approvedDeclare(s);
        if(m.from!==1)approvedHook(s,"rest",id,m.from,u);
        if(m.boost)approvedHook(s,"rest",id,m.from+3,p.field[m.from+3]!);
        if(m.boost && p.field[m.from+3]?.key===27)p.field[m.from+3]!.recycle=true;
        if(m.from!==1 && u.key===20 && p.soul.length)s.steps.push(event(id,20,"vent",1,true));
        reviewAttack(s);
        approvedHook(s,"attack",id,m.from,u);
        approvedGuardStart(s);
      } else {
      if (m.boost) {
        const rear = p.field[m.from + 3]!;
        if (rear.key === 27 || rear.key === 32) rear.recycle = true;
        if (rear.key === 55) s.attack.milk = p.hand.length >= 4;
        if (u.key === 29) grant(u, 5, u, "Boosted");
      }
      if (u.key === 33 && m.from === 1 && allies.some((i) => p.field[i]))
        s.steps.push(event(id, u.key, "retire"));
      if (m.from !== 1 && (u.key === 20 || u.key === 74) && p.soul.length)
        s.steps.push(event(s.active, u.key, "vent", 1, true));
      if(p.roundTwo)reviewAttack(s);
      attacking02(s);
      extra.declareAttack(s);
      }
      windowEnd(s, attackWindow, "On attack", u);
      s.phase = "guard";
      s.log.push(
        info(u).name +
          " attacks " +
          info(q.field[m.to]!).name +
          " for " +
          number(offense(s, m.from, m.boost)) +
          ".",
      );
      break;
    }
    case "guard":
    case "intercept":
    case "sentinel": {
      const c = "id" in m ? take(m.id) : p.field[m.slot]!;
      if (m.kind === "intercept") {
        (a.intercepts ??= []).push(c.id);
        p.field[m.slot] = null;
      }
      if (m.kind === "sentinel") {
        p.drop.push(take(m.discard));
        s.log.push(
          who +
            " discarded " +
            info(p.drop.at(-1)!).name +
            " for a perfect guard.",
        );
        a.blocked = true;
        a.perfectId = c.id;
      }
      if (
        !p.approvedSet && c.key === 70 &&
        info(p.field[1]!).nation === "Dragon Empire" &&
        p.hand.length < q.hand.length &&
        canFlip(p, 1)
      )
        a.hagakure = (a.hagakure ?? 0) + 1;
      a.guards.push(c);
      if(p.roundTwo){
        const bonus=sisterBonus(p,a.guards);
        for(const g of a.guards)if(g.key===18){
          a.shield+=bonus-(a.shieldBonuses?.[g.id]??0);
          (a.shieldBonuses??={})[g.id]=bonus;
        }
      }
      if(p.approvedSet)approvedGuard(s,c,m.kind==="intercept");
      else {
      if (c.key === 6007 && a.from === 1 && info(q.field[1]!).grade <= 2)
        a.blocked = true;
      if (c.key === 3074 && p.soul.length >= 6) {
        a.shield += 5;
        (a.shieldBonuses ??= {})[c.id] = 5;
      }
      a.shield +=
        m.kind === "intercept" ? interceptShield(p, c) : info(c).guard;
      }
      s.log.push(who + " guards with " + info(c).name + ".");
      break;
    }
    case "pass":
      const guardWindow = windowStart(s);
      // Lock the guard draft before asking the attacker to discard.
      if(p.approvedSet)approvedBeforePass(s);
      else {
      for (let j = 0; j < (a.hagakure ?? 0); j++)
        s.steps.push(event(id, 70, "flip", 1, true));
      for (const c of a.guards)
        if (c.key === 2026)
          s.steps.push({ ...event(id, c.key, "search02", 1, true), source: c });
      extra.beforePass(s, id);
      }
      windowEnd(s, guardWindow, "On guard");
      a.pendingPass = true;
      break;
    case "reveal":
      const checkWindow = windowStart(s);
      s.check = p.deck.pop()!;
      if(!p.approvedSet)drive02(s);
      if(p.roundTwo && s.phase==="drive" && (p.field[1]?.key===8 || (p.personaSet && p.field[1]?.key===6)))reviewDrive(s);
      if(!p.approvedSet)extra.onDrive(s);
      else if(s.phase==="drive")approvedHook(s,"drive",id,1,s.check);
      if (
        !p.roundTwo && s.phase === "drive" &&
        p.field[1]?.key === 8 &&
        info(s.check).grade === 3 &&
        info(s.check).nation === "Brandt Gate" &&
        allies.some((i) => p.field[i])
      )
        s.steps.push(event(id, 8, "stand"));
      windowEnd(s, checkWindow, "Check", p.field[1]!);
      s.log.push(
        who +
          " · " +
          s.phase +
          " check · " +
          info(s.check).name +
          " " +
          (info(s.check).trigger || ""),
      );
      break;
    case "power":
      grant(p.field[m.slot]!, rules.trigger, s.check!, s.phase + " trigger");
      s.secondary = true;
      s.log.push(info(p.field[m.slot]!).name + " gains +5K.");
      break;
    case "critical":
      p.field[m.slot]!.critical++;
      s.log.push(info(p.field[m.slot]!).name + " gains one critical.");
      s.effectDone = true;
      break;
    case "drawTrigger":
      draw(s, id);
      s.effectDone = true;
      break;
    case "stand":
      if(p.approvedSet){p.field[m.slot]!.rest=false;approvedHook(s,"stand",id,m.slot,p.field[m.slot]!)}
      else if (m.slot !== 1) extra.observeStand(p, m.slot);
      p.field[m.slot]!.noDrive = true;
      if (m.slot !== 1)
        s.log.push("Stand " + info(p.field[m.slot]!).name + ".");
      s.effectDone = true;
      break;
    case "heal":
      p.drop.push(...p.damage.splice(m.slot, 1));
      s.log.push(who + " healed one damage.");
      s.effectDone = true;
      break;
    case "collect":
      collect(s);
      break;
    case "end":
      if(p.approvedSet)approvedHook(s,"end",id,1,p.field[1]!);
      for (const i of allies)
        if (p.field[i]?.retireAtEnd)
          s.log.push(retire(s, p, i) + " retired at turn end.");
      for (const i of allies)
        if (p.field[i]?.recycle) {
          s.log.push(info(p.field[i]!).name + " returned to the deck.");
          returnToDeck(p, i);
          s.seed = shuffle(p.deck, s.seed);
        }
      if(!p.approvedSet)extra.turnEnd(s, p);
      returnStride(p);
      for (const r of s.players)
        for (const u of r.field)
          if (u) {
            u.bonus = 0;
            delete u.effects;
            u.critical = 1;
            u.blaze = false;
            u.noDrive = false;
            if(r.roundTwo){delete u.extraDrive; if(u.key===4)delete u.singleDrive;}
          }
      s.finishTurn = true;
      break;
  }
  endSupportAction(s, old, id, m);
  const immediate = new Set<string>();
  extra.flushExpansion(s, immediate);
  if(!p.approvedSet)revealTop(s);
  extra.flushExpansion(s, immediate);
  // A preceding discard can equalize hand sizes or spend the last face-up damage.
  while (
    s.steps[0]?.kind === "effect" &&
    !s.steps[0].approved && s.steps[0].mode === "flip" &&
    [35, 69, 70].includes(s.steps[0].key) &&
    legal(s).every((m) => m.kind === "skip")
  )
    s.steps.shift();
  if (s.attack?.waitForCall && !s.steps.length) {
    delete s.attack.waitForCall;
    settle(s);
  }
  if (s.attack?.pendingPass && !s.steps.length) {
    delete s.attack.pendingPass;
    if (s.attack.drive) s.phase = "drive";
    else settle(s);
  }
  if (s.resumeRide && !s.steps.length) {
    delete s.resumeRide;
    afterRide(s, s.players[s.active]);
  }
  extra.flushExpansion(s, immediate);
  if (s.finishTurn && !s.steps.length) {
    delete s.finishTurn;
    for (const player of s.players) if(player.approvedSet) {
      delete player.approvedData;
      delete player.supportTurn;
      for(const u of player.field) if(u){
        const keepMandala = player.supportSet && u.approvedData?.keepMandala;
        delete u.approvedData;delete u.backAttack;delete u.singleDrive;delete u.extraDrive;
        if (keepMandala) u.approvedData = { mandala: true };
        u.bonus=0;delete u.effects;u.critical=1;u.noDrive=false
      }
    }
    s.turn++;
    s.active = other(s.active);
    begin(s);
  }
  if(p.personaSet && old.players[id].soul.length && !p.soul.length && p.field[1]?.key===2007)
    approvedHook(s,"emptySoul",id,1,p.field[1]);
  if(!p.approvedSet)soulGrowth(s, old);
  if (s.check && s.secondary && s.effectDone) collect(s);
  extra.flushExpansion(s, immediate);
  if (s.phase !== "over" && !s.check)
    for (const seat of [0, 1] as Seat[])
      if (!s.players[seat].deck.length) {
        win(s, other(seat), "Deck empty.");
        break;
      }
  trackSteps(s, old.steps[0]);
  recordSkills(old, s, m, immediate);
  return s;
}
