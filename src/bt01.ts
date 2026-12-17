import {approvedChoices, approvedHook} from "./approved";
import { effectChoices02, galleryCopies, retired02 } from "./bt02";
import { reviewChoices, type ReviewOp } from "./review-effects";
import { grant } from "./battle";
import { cards, info, type Card } from "./cards";
import type { Seat, State, Move, Player } from "./game";

// Each pending decision belongs to the player making the selection. In
// particular, retirement and forced discards can interrupt the other turn.
import { choices, observeStand, retired, type Sequence } from "./expansions";
const labels = {
  option: "Use skill",
  library: "Choose from deck",
  soulPick: "Choose from Soul",
  revealTop: "Reveal the top card",
  circle: "Choose an Ally circle",
  grant: "Choose a unit to power up",
  enemy: "Retire an opposing Ally",
  mill02: "Send two cards to Drop",
  dive: "Move this attacker into Soul",
  bounce: "Return an Ally to hand",
  sacrifice: "Retire an Ally",
  material02: "Choose a named Ally for Soul",
  handCall: "Call from hand",
  handSoul: "Move a hand card to Soul",
  search02: "Search deck",
  drop02: "Call from Drop",
  look: "Choose how many to look at",
  peek: "Choose top or bottom",
  flip: "Flip",
  counter: "Counter Flip 1",
  vent: "Vent",
  freeze: "Choose an opposing Ally to freeze",
  stand: "Stand an Ally",
  retire: "Retire one of your Allies",
  draw: "Choose how many to draw",
  return: "Return a hand card to the deck",
  discard: "Choose a hand card to discard",
  essence: "Essence 1",
  shieldon: "Search for Shieldon",
};
export type Mode = keyof typeof labels;
export type Effect = {
  approved?: {op:string; label:string; [key:string]:any};
  review?: ReviewOp;
  // Only one replacement can resolve before the original skill continues.
  afterRescue?: Effect;
  retiredByPersona?: boolean;
  enemyPersonaChosen?: boolean;
  onRetire?: "power" | "drive" | "refund" | "drawTwo";
  rewardedSource?: Card;
  announced?: boolean;
  identity?: {
    card: Card;
    timing: string;
    id: string;
    initial: number;
    controller: Seat;
  };
  sequence?: Sequence;
  kind: "effect";
  seat: Seat;
  key: number;
  mode: Mode;
  remaining: number;
  optional: boolean;
  persona?: boolean;
  source?: Card;
  copy?: string;
  used?: number[];
  pool?: string[];
  plan?: { slot: number; id: string }[];
};
export const effectTitle = (e: Effect) =>
  cards[e.key].name +
  " · " +
  (e.approved?.label ?? e.sequence?.label ?? labels[e.mode]) +
  (e.mode === "flip" || e.mode === "vent" ? " " + e.remaining : "");

export function event(
  seat: Seat,
  key: number,
  mode: Mode,
  remaining = 1,
  optional = false,
): Effect {
  return { kind: "effect", seat, key, mode, remaining, optional };
}
export function effectMoves(s: State, e: Effect): Move[] {
  if(e.approved) return approvedChoices(s,e);
  if (e.review) return reviewChoices(s, e);
  if (e.sequence) return choices(s, e);
  const p = s.players[e.seat],
    q = s.players[1 - e.seat];
  const moves: Move[] = [];
  const pick = (value: number) => moves.push({ kind: "pick", value });
  if (e.source && !["counter", "flip", "vent", "freeze"].includes(e.mode)) {
    for (const value of effectChoices02(s, e)) {
      if (e.mode === "search02" || e.mode === "drop02") {
        galleryCopies(s, e, value).forEach((c, i) =>
          i ? moves.push({ kind: "pick", value, copy: c.id }) : pick(value),
        );
      } else pick(value);
    }
  } else
    switch (e.mode) {
      case "peek":
        if (p.deck.length) {
          pick(0);
          pick(1);
        }
        break;
      case "counter":
      case "flip":
        if ([69, 70].includes(e.key) && p.hand.length >= q.hand.length) break;
        if (
          e.mode === "flip" &&
          p.damage.filter((d) => d.up).length < e.remaining
        )
          break;
        p.damage.forEach((d, i) => {
          if (d.up === (e.mode === "flip")) pick(i);
        });
        break;
      case "vent":
        if (p.soul.length >= e.remaining) p.soul.forEach((_, i) => pick(i));
        break;
      case "freeze":
      case "stand":
      case "retire":
        (e.mode === "freeze" ? q : p).field.forEach((u, i) => {
          if (u && i !== 1) pick(i);
        });
        break;
      case "draw":
        for (let i = 0; i <= Math.min(5, p.deck.length); i++) pick(i);
        break;
      case "discard":
      case "return":
        p.hand.forEach((_, i) => pick(i));
        break;
      case "shieldon":
        if (p.deck.some((c) => c.key === 67)) pick(67);
        break;
      case "essence":
        if (p.deck.length) pick(1);
        break;
    }
  if (e.optional || !moves.length) moves.push({ kind: "skip" });
  return moves;
}
export const canFlip = (p: Player, n: number) =>
  p.damage.filter((d) => d.up).length >= n;
export function placed(s: State, slot: number) {
  const seat = s.active,
    p = s.players[seat],
    key = p.field[slot]!.key;
  const nation = info(p.field[1]!).nation;
  if (!p.roundTwo && key === 7 && nation === "Keter Sanctuary" && p.deck.length)
    return event(seat, key, "peek");
  if (
    (key === 59 || key === 62) &&
    slot !== 1 &&
    nation === "Brandt Gate" &&
    p.damage.some((d) => !d.up)
  )
    return event(seat, key, "counter");
  if ((key === 39 || key === 79) && canFlip(p, 2))
    return event(seat, key, "flip", 2, true);
}
export function onHit(s: State) {
  const a = s.attack!,
    seat = s.active,
    p = s.players[seat],
    q = s.players[1 - seat];
  const key = p.field[a.from]!.key,
    nation = info(p.field[1]!).nation;
  if (
    ((!p.roundTwo && key === 6) || key === 28) &&
    p.soul.length >= 8 &&
    canFlip(p, 5)
  )
    s.steps.push(event(seat, key, "flip", 5, true));
  if (
    !p.roundTwo &&
    (key === 25 || (key === 17 && nation === "Keter Sanctuary")) &&
    canFlip(p, 2)
  )
    s.steps.push({
      ...event(seat, key, "flip", 2, true),
      persona: a.from === 1,
    });
  if (key === 71 && nation === "Dark States" && p.deck.length)
    s.steps.push(event(seat, key, "essence", 1, true));
  if (canFlip(p, 1)) {
    const options: Effect[] = [];
    if (key === 35) options.push(event(seat, key, "flip", 1, true));
    if (
      p.hand.length < q.hand.length &&
      a.boost &&
      p.field[a.from + 3]?.key === 69 &&
      cards[key].nation === "Dragon Empire"
    )
      options.push(event(seat, 69, "flip", 1, true));
    if (options.length > 1) s.steps.push({ kind: "priority", options });
    else s.steps.push(...options);
  }
}
export function pendingRescue(s:State, id:string){
  return s.steps.find((e): e is Effect=> e.kind==="effect" && e.review==="rescue" && e.copy===id);
}
export function retire(s: State, p: Player, slot: number, combatOrReplace = false) {
  const c = p.field[slot]!;
  p.field[slot] = null;
  const boss=p.field[1], seat=s.players[0]===p?0:1;
  if(!combatOrReplace && p.personaSet && c.key===2 && seat!==s.active && boss?.key===10 && p.hand.length &&
    !p.approvedData?.retireSource && !p.usedSkills?.includes(boss.id+"/10.AUTO.2")){
    p.drop.push(...(c.under??[]));
    s.steps.unshift({...event(seat,10,"discard",1,true),source:{key:10,id:boss.id},review:"rescue",copy:c.id,used:[slot],
      ...(p.supportSet && c.approvedData?.enemyPersonaChosen ? {enemyPersonaChosen:true}: {})});
    return info(c).name;
  }
  p.drop.push({ key: c.key, id: c.id }, ...(c.under ?? []));
  if(p.approvedSet){
    approvedHook(s,"retire",s.players[0]===p?0:1,slot,c,p.approvedData?.retireSource);
    return info(c).name;
  }
  retired02(s, p, c);
  retired(s, p, c);
  if (c.key === 34 && canFlip(p, 1))
    s.steps.push(event(p === s.players[0] ? 0 : 1, 34, "flip", 1, true));
  return info(c).name;
}
export function returnToDeck(p: Player, slot: number) {
  const u = p.field[slot]!;
  p.deck.push({ key: u.key, id: u.id });
  p.drop.push(...(u.under ?? []));
  p.field[slot] = null;
}
export function resolveEffect(
  s: State,
  e: Effect,
  i: number | undefined,
  shuffle: (cards: Card[], seed: number) => number,
) {
  const { seat, mode, key } = e,
    other = seat === 0 ? 1 : 0,
    p = s.players[seat],
    q = s.players[other];
  const log = (text: string) => s.log.push(cards[key].name + " · " + text);
  const shuffleDeck = () => {
    s.seed = shuffle(p.deck, s.seed);
  };
  const draw = (n: number) => {
    const count = Math.min(n, p.deck.length);
    for (let j = 0; j < count; j++) p.hand.push(p.deck.pop()!);
    log("Draw " + count + ".");
  };
  if (mode === "shieldon") {
    if (i === 67) {
      p.hand.push(
        ...p.deck.splice(
          p.deck.findIndex((c) => c.key === 67),
          1,
        ),
      );
      log("Revealed Shieldon and added it to hand.");
    }
    shuffleDeck();
    return;
  }
  if (i === undefined) {
    log("No effect.");
    return;
  }
  switch (mode) {
    case "peek":
      if (i === 1) p.deck.unshift(p.deck.pop()!);
      log("Checked the top card.");
      break;
    case "counter":
      p.damage[i].up = true;
      log("Counter Flip 1.");
      break;
    case "flip":
      p.damage[i].up = false;
      log("Flip 1.");
      if (e.remaining > 1) {
        s.steps.unshift({ ...e, optional: false, remaining: e.remaining - 1 });
        break;
      }
      if (key === 6 || key === 28) s.steps.unshift(event(seat, key, "vent", 8));
      else if (key === 17 || key === 25) {
        if (key === 25 && e.persona) {
          draw(2);
          s.steps.unshift(event(seat, key, "return"));
        } else draw(1);
      } else if (key === 39 || key === 79)
        s.steps.unshift(event(seat, key, "freeze"));
      else if (key === 34)
        s.steps.unshift(event(seat, key, "shieldon", 1, true));
      else if (q.hand.length) s.steps.unshift(event(other, key, "discard"));
      break;
    case "vent":
      p.drop.push(...p.soul.splice(i, 1));
      log("Vent 1.");
      if (e.remaining > 1) {
        s.steps.unshift({ ...e, optional: false, remaining: e.remaining - 1 });
        break;
      }
      if (key === 6) s.steps.unshift(event(seat, key, "draw"));
      else if (key === 28) {
        p.field.forEach((_, i) => observeStand(p, i));
        log("Stand all your units.");
      } else {
        s.attack!.rush = true;
        s.attack!.attackBonus = (s.attack!.attackBonus ?? 0) + 5;
        log("Power +5,000 for this battle.");
      }
      break;
    case "freeze":
      q.field[i]!.frozen = true;
      log(info(q.field[i]!).name + " skips its next Stand phase.");
      break;
    case "stand":
      observeStand(p, i);
      log("Stand " + info(p.field[i]!).name + ".");
      break;
    case "retire": {
      const attacker = p.field[s.attack!.from]!;
      const retired = retire(s, p, i);
      if (i === s.attack!.from + 3) s.attack!.boost = false;
      grant(attacker, 5, attacker, "Retired " + retired);
      log(retired + " retired. Power +5,000 until end of turn.");
      break;
    }
    case "draw":
      draw(i);
      break;
    case "return":
      p.deck.push(...p.hand.splice(i, 1));
      shuffleDeck();
      log("Returned one card and shuffled.");
      break;
    case "discard":
      p.drop.push(...p.hand.splice(i, 1));
      log("Discarded " + info(p.drop.at(-1)!).name + ".");
      break;
    case "essence":
      p.soul.push(p.deck.pop()!);
      log("Essence 1.");
      break;
  }
}
