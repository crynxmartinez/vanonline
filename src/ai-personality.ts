import { bossPlan, type AIProfile } from "./ai-plans";
import { info } from "./cards";
import { actor, other, type Move, type State } from "./game";

// Score only the existing legal options. Do not simulate a move here, since
// resolving it could reveal a draw, check or shuffle to the policy.
export function personality(s: State, anchor: number, profile: AIProfile) {
  const id = actor(s), p = s.players[id], rival = s.players[other(id)];
  const persona = p.field[1]!;
  const plan = bossPlan(anchor);
  const ready = persona.key === anchor;
  const copies = p.hand.filter(c => c.key === anchor).length;
  const keep = plan?.keepCopy && copies === 1;
  const up = p.damage.filter(c => c.up).length;
  const style = profile !== "Adaptive" ? profile
    : rival.damage.length >= 4 ? "Aggressive"
    : p.damage.length >= 4 ? "Defensive"
    : plan?.profile ?? "Combo";
  const save = style === "Combo" || style === "Defensive";
  const step = s.steps[0];

  function strike(m: Extract<Move, { kind: "strike" }>, score: number) {
    if (score < 0) return score;
    const center = m.to === 1;
    if (style === "Aggressive" || rival.damage.length === 5)
      return score + (center ? 100 : 0) + (m.from === 1 ? 12 : 0);
    if (style === "Control" && !center && rival.damage.length < 4)
      return score + 65 + (rival.field[m.to + 3] ? 8 : 0);
    if (ready && plan) {
      if (plan.lead === "ally" && !center && m.from === 1) return score + 50;
      if (plan.lead === "flank" && m.from !== 1) return score + 75;
      if (plan.lead === "center" && m.from === 1 && center) return score + 45;
    }
    return score;
  }

  function pick(i: number, score: number) {
    if (step.kind !== "effect") return score;
    const op = step.approved?.op;
    if (step.key === anchor) {
      if (op === "chooseCost") {
        // Stern and Giraffa save a second card by using the copy.
        const spendCopy = anchor === 4008 || anchor === 4005 || copies > 1 || !save;
        return i === Number(spendCopy) ? 50 : 1;
      }
      if (op === "riviereCost") return i === Number(save && keep) ? 50 : 1;
      if (op === "discardBoss" || step.approved?.copy) return 60;
      if (op === "path" && i === 3 && (anchor === 4004 || anchor === 4006))
        return anchor === 4004 || rival.field.filter(Boolean).length > 2 ? 50 : 1;
    }
    if (step.mode === "flip" && step.optional && step.key !== anchor &&
        plan && up - step.remaining < plan.flip && save) return -1;
    if (step.mode === "discard" || step.mode === "handSoul" || step.mode === "return") {
      if (keep && p.hand[i]?.key === anchor && step.key !== anchor && save) return -5;
    }
    if (step.mode === "enemy" && rival.field[i]) {
      const grade = info(rival.field[i]!).grade;
      if (step.key === 3001 || step.key === 2006) return 40 - grade * 10;
      if (step.key === 36) return 10 + grade * 10;
      if (style === "Control") return score + (i < 3 ? 20 : 0);
    }
    if (step.mode === "circle" && !p.field[i] && s.phase === "battle")
      return i < 3 ? 60 : 25;
    return score;
  }

  return (m: Move, score: number) => {
    if (m.kind === "strike") return strike(m, score);
    if (m.kind === "pick") return pick(m.value, score);
    if (m.kind === "skill" && m.slot === 1 && ready && score > 0 && style === "Combo")
      return score + 35;
    if (m.kind === "sentinel" && keep && p.hand.find(c => c.id === m.discard)?.key === anchor)
      return score - 10;
    if (m.kind !== "ride" && m.kind !== "handRide" && m.kind !== "deploy") return score;
    const card = p.hand.find(c => c.id === m.id)!;
    if (m.kind === "ride") {
      if (keep && card.key === anchor) return 1;
      return plan && save && score > 20 ? score + 20 : score;
    }
    if (m.kind === "handRide") {
      if (keep && card.key === anchor && p.ride.some(c => c.key === anchor)) return 0;
      return score;
    }
    if (m.kind !== "deploy") return score;
    if (ready && anchor === 6006) return -1;
    if (keep && card.key === anchor) return -1;
    if (style === "Defensive" && (p.hand.length <= 3 || info(card).guard >= 10))
      return -1;
    if (ready && anchor === 2009 && m.slot < 3 && (p.field[0] || p.field[2])) return -1;
    if (score < 0) return score;
    if (ready && [2009, 4008, 5006].includes(anchor) && m.slot === 4) return score + 35;
    if (style === "Aggressive" && m.slot < 3) return score + 15;
    return score;
  };
}
