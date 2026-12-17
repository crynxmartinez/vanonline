import { info } from "./cards";
import {
  apply,
  defense,
  legal,
  offense,
  ready,
  start,
  type Move,
  type Player,
  type State,
} from "./game";
import { builtins, type Deck } from "./workshop";

type Challenge = {
  name: string;
  objective: string;
  hint: string;
  setup: () => State;
  evaluate: (s: State) => "play" | "won" | "lost";
  bonus: (s: State) => boolean;
};

// Replace complete stacks before shuffling. start checks both lists and assigns
// physical IDs, so even repeated copies in a puzzle use normal move validation.
function position(changes: Record<number, number>, opening = false) {
  const list: Deck = structuredClone(builtins[0]);
  const replace = (key: number) => changes[key] ?? key;
  list.ride = list.ride.map(replace);
  list.units = list.units.map(([key, count]) => [replace(key), count]);
  const state = start(list.team, 514, 0, [list, builtins[1]]);
  state.turn = opening ? 1 : 7;
  state.phase = opening ? "ride" : "main";
  state.openingGrade = opening ? 0 : 3;
  state.log = ["Challenge · Fixed position"];
  for (const p of state.players) {
    p.eligibilitySet = p.chainSet = p.supportSet = p.personaSet = p.roundTwo = p.approvedSet = true;
    p.deck.unshift(...p.hand.splice(0));
    if (opening) continue;
    const [one, two, three] = p.ride.splice(0);
    p.soul.push(p.field[1]!, one, two);
    p.history.push(one, two, three);
    p.field[1] = ready(three);
  }
  return state;
}

function take(p: Player, key: number) {
  const index = p.deck.findIndex((c) => c.key === key);
  if (index < 0) throw Error("Missing challenge card " + key);
  return p.deck.splice(index, 1)[0];
}

function damage(p: Player, ...keys: number[]) {
  p.damage = keys.map((key) => ({ ...take(p, key), up: true }));
}

function top(p: Player, ...keys: number[]) {
  p.deck.push(...keys.map((key) => take(p, key)).reverse());
}

function attackReady(s: State) {
  return s.phase === "battle" && !s.steps.length && !s.attack;
}

export const challenges: Challenge[] = [
  {
    name: "Closing strike",
    objective: "Deal two damage and win this turn. ★ Win in one attack.",
    hint: "Blaster Blade is in Soul. Use Gancelot’s Flip 2 for Power and Critical. Ties hit.",
    setup() {
      const s = position({ 1: 10, 10: 1 });
      const [p, q] = s.players;
      damage(p, 9, 44);
      damage(q, 24, 51, 52, 53);
      p.field[0] = ready(take(p, 21));
      p.hand = [take(p, 42), take(p, 42)];
      q.hand = [take(q, 49)];
      top(p, 21, 41);
      top(q, 22, 23);
      return s;
    },
    evaluate: (s) =>
      s.winner === 0 ? "won" : s.active || s.phase === "over" ? "lost" : "play",
    bonus: (s) => s.battles?.length === 1,
  },
  {
    name: "Hold at five",
    objective: "Survive three attacks at five damage. ★ Keep a card in hand.",
    hint: "Each outside column needs 10K shield. Combine an Intercept with a 10K guard against the Persona.",
    setup() {
      const s = position({});
      const [p, q] = s.players;
      damage(p, 1, 9, 10, 43, 44);
      p.field[0] = ready(take(p, 21));
      p.hand = [12, 46, 47, 42].map((key) => take(p, key));
      top(p, 41, 9);
      for (const slot of [0, 2]) q.field[slot] = ready(take(q, 22));
      for (const slot of [3, 4, 5]) q.field[slot] = ready(take(q, 48));
      top(q, 24, 23);
      s.phase = "battle";
      s.active = 1;
      return s;
    },
    evaluate: (s) =>
      s.phase === "over" || !s.active
        ? "lost"
        : attackReady(s) && s.battles?.length === 3
          ? "won"
          : "play",
    bonus: (s) => s.players[0].hand.length > 0,
  },
  {
    name: "Twin Blasters",
    objective:
      "Move both Blasters into Soul with Majesty this turn. ★ Attack with Blade first.",
    hint: "Call Star Call Trumpeter and Flip 2 to find Blaster Dark. Call Blade separately, then attack with Majesty.",
    setup() {
      const s = position({ 1: 5002, 41: 4024, 43: 5003, 2: 26, 21: 2 });
      const p = s.players[0];
      // Keep the grade 2 Ride in Soul distinct from both pieces.
      p.hand = [take(p, 5003), take(p, 2)];
      damage(p, 44, 9);
      return s;
    },
    evaluate(s) {
      if (s.active || s.phase === "over") return "lost";
      if (
        [2, 4024].every((key) =>
          s.players[0].soul.some((c) => c.key === key),
        ) &&
        !s.steps.length
      )
        return "won";
      return attackReady(s) && s.players[0].field[1]?.rest ? "lost" : "play";
    },
    bonus: (s) => s.battles?.[0]?.attacker === info({ key: 2 }).name,
  },
  {
    name: "Three cards left",
    objective:
      "Finish your Persona attack with at least five cards in hand. ★ Reach six.",
    hint: "With six Soul, Tsukuyomi can Flip 2 once. Put a card in Soul, then use both drive checks.",
    setup() {
      const s = position({ 1: 3006, 2: 3007, 42: 3073, 3: 3039 });
      const p = s.players[0];
      damage(p, 43, 44, 41, 9);
      p.soul.push(take(p, 41), take(p, 43), take(p, 44));
      p.hand = [take(p, 11), take(p, 21), take(p, 10)];
      top(p, 21, 41, 43, 44, 21, 9);
      top(s.players[1], 22);
      return s;
    },
    evaluate(s) {
      if (s.active || s.phase === "over") return "lost";
      if (!attackReady(s) || !s.players[0].field[1]?.rest) return "play";
      return s.players[0].hand.length >= 5 ? "won" : "lost";
    },
    bonus: (s) => s.players[0].hand.length >= 6,
  },
  {
    name: "First in line",
    objective:
      "Resolve Cocoa and call Barcgal behind your Persona. ★ Put the grade 3 on the bottom.",
    hint: "Choose either skill first. If Cocoa puts the card on the bottom, grant +3,000 to a unit. Call Barcgal on Back C.",
    setup() {
      const s = position({ 43: 7 }, true);
      const p = s.players[0];
      p.hand = [7, 11, 21, 42, 44].map((key) => take(p, key));
      p.deck.unshift(take(p, 12));
      top(p, 9);
      return apply(s, { kind: "handRide", id: p.hand[0].id });
    },
    evaluate: (s) =>
      s.steps.length
        ? "play"
        : s.players[0].field[4]?.key === 3
          ? "won"
          : "lost",
    bonus: (s) => s.players[0].deck[0]?.key === 9,
  },
];

// Fixed pressure for the defense puzzle. Elsewhere the rival blocks a
// stoppable attack and passes. No decision consults either draw pile.
export function challengeAI(index: number, s: State): Move {
  const moves = legal(s);
  if (index === 1 && s.phase === "battle") {
    const column = [0, 1, 2][s.battles?.length ?? 0];
    const strike = moves.find(
      (m) => m.kind === "strike" && m.from === column && m.to === 1 && m.boost,
    );
    if (strike) return strike;
  }
  if (s.phase === "guard" && !s.steps.length) {
    const a = s.attack!;
    const needed = offense(s, a.from, a.boost, a.to) - defense(s);
    const guard = moves.find(
      (m) =>
        m.kind === "guard" &&
        needed >= 0 &&
        info(s.players[1].hand.find((c) => c.id === m.id)!).guard > needed,
    );
    return guard ?? moves.find((m) => m.kind === "pass")!;
  }
  return (
    moves.find(
      (m) => (m.kind === "power" || m.kind === "critical") && m.slot === 1,
    ) ??
    moves.find((m) => m.kind === "skip") ??
    moves[0]
  );
}
