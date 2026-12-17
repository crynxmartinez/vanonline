import {
  start,
  practice,
  apply,
  ready,
  defense,
  offense,
  type Move,
  type State,
} from "./game";
import { info } from "./cards";
export const objectives = [
  [
    "Pick cards to replace.",
    "Review marked cards or keep all.",
    "Confirm the redraw once.",
  ],
  [
    "Choose Ride Deck and discard one card.",
    "Call your starter or draw a card.",
    "Call a grade 0 or 1 from hand to an Ally circle.",
  ],
  [
    "Select your center Persona.",
    "Target the opposing Persona directly ahead.",
    "Choose Boost to add the supporter behind you.",
  ],
  [
    "Tap a shield from your hand.",
    "Check that defense exceeds attack. Ties hit.",
    "Confirm guard and watch the drive checks.",
  ],
];
export type Training = {
  index: number;
  guided: boolean;
  card: number;
  seed: number;
  done: boolean;
  tip: string;
};
export function position(t: Training) {
  const s=initialLesson(t);
  for(const p of s.players)p.eligibilitySet = p.chainSet = p.supportSet = p.personaSet = p.roundTwo = p.approvedSet = true;
  return s;
}
function initialLesson(t: Training){
  if (t.index < 0) return practice(t.card, t.seed);
  if (!t.index) return start("Royal Paladin", t.seed, 0);
  if (t.index === 1) {
    const s = apply(start("Royal Paladin", t.seed, 0), {
      kind: "redraw",
      ids: [],
    });
    const p = s.players[0];
    for (let i = 0; i < 2; i++) {
      const ix = p.deck.findIndex((c) => info(c).grade === 1);
      [p.hand[i], p.deck[ix]] = [p.deck[ix], p.hand[i]];
    }
    return s;
  }
  const s = practice(42, t.seed),
    [p, q] = s.players;
  p.field[1] = ready({ key: 9, id: "teacher" });
  p.field[4] = ready({ key: 42, id: "support" });
  s.phase = "battle";
  s.log = ["Practice · Choose a column."];
  if (t.index === 2) return s;
  s.active = 1;
  p.hand.unshift({ key: 47, id: "lessonShield" });
  q.deck.push({ key: 48, id: "checkOne" }, { key: 48, id: "checkTwo" });
  return apply(s, { kind: "strike", from: 1, to: 1, boost: false });
}
export function warning(t: Training, s: State, m: Move) {
  if (t.index === 1) {
    if (s.phase === "ride" && !s.steps.length && m.kind !== "ride")
      return objectives[1][0];
    if (s.phase === "main" && !s.steps.length && m.kind !== "deploy")
      return objectives[1][2];
  }
  if (
    t.index === 2 &&
    s.phase === "battle" &&
    (m.kind !== "strike" || !m.boost || m.from !== 1 || m.to !== 1)
  )
    return "Select both center Personas, then Boost with the Ally directly behind yours.";
  if (
    t.index === 3 &&
    s.phase === "guard" &&
    m.kind === "pass" &&
    !s.attack!.blocked &&
    defense(s) <= offense(s, s.attack!.from, s.attack!.boost)
  )
    return "Add a shield. A tie still hits.";
  return "";
}
export function completed(t: Training, s: State, m: Move) {
  return (
    [
      m.kind === "redraw",
      m.kind === "deploy",
      m.kind === "strike" && m.boost,
      t.index === 3 &&
        s.phase === "battle" &&
        !s.attack &&
        s.log.at(-1) === "Attack stopped.",
    ][t.index] || false
  );
}
