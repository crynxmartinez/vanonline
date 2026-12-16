import { apply, ready, start, type Move, type State } from "../game";
import { grant } from "../battle";

export function duel(persona = false) {
  const s = start("Royal Paladin", 91, 1);
  s.phase = "battle";
  s.turn = 5;
  const [defender, attacker] = s.players;
  attacker.field[1] = ready({ key: 2, id: "blade" });
  attacker.field[0] = ready({ key: 42, id: "sage" });
  attacker.field[persona ? 1 : 0]!.bonus = persona ? 9 : 10;
  attacker.deck.push({ key: 12, id: "check" });
  defender.field[1] = ready({ key: 1, id: "alfred" });
  defender.field[1]!.bonus = 2;
  defender.hand = [47, 47, 11, 73, 42].map((key, i) => ({
    key,
    id: "private-" + i,
  }));
  return s;
}
export const play = (s: State, ...moves: Move[]) =>
  moves.reduce((state, move) => apply(state, move), s);
export const guard = { kind: "guard", id: "private-0" } as const;
export const pass = { kind: "pass" } as const;
export const strike = (from = 0, to = 1) =>
  ({ kind: "strike", from, to, boost: false }) as const;

export function scene(name: string): [State, State] {
  if (name === "buff") {
    const s = duel();
    s.active = 0;
    s.phase = "main";
    const f = s.players[0].field;
    for (const i of [0, 1, 2, 4])
      f[i] = ready({ key: [2, 2004, 42, 0, 44][i], id: "ally" + i });
    // One simultaneous, public resolution for testing grouped target feedback.
    const after = structuredClone(s);
    after.skillCues = [{ kind: "AUTO", seq: 1, key: 2004, slot: 1, seat: 0 }];
    for (const i of [0, 2, 4])
      grant(after.players[0].field[i]!, 5, f[1]!, "Skill");
    return [s, after];
  }
  const tie = name === "tie";
  const s = play(duel(tie), strike(tie ? 1 : 0), guard);
  if (!tie) return [s, apply(s, pass)];
  const checked = play(s, pass, { kind: "reveal" });
  return [
    checked,
    play(checked, { kind: "power", slot: 1 }, { kind: "critical", slot: 0 }),
  ];
}
