// Test-only pieces for exercising rules that have no eligible BT01 cards.
import { beforeAll, afterAll } from "vitest";
import { cards } from "../cards";
import { builtins } from "../workshop";
import { practice as exercise, ready } from "../game";
import { labCard } from "../advanced";
import { describeSkill } from "../skill-spec";
const examples = [
  "leader",
  "stride",
  "guardian",
  "order",
  undefined,
  "blitz",
  "partner",
  "dress",
  "rally",
] as const;
beforeAll(() =>
  examples.forEach((mechanic, i) => {
    const key = 9101 + i;
    const base = cards[[1, 1, 1, 21, 47, 42, 1, 43, 43][i]];
    cards[key] = {
      ...base,
      key,
      name: "Test " + i,
      mechanic,
      grade: [3, 4, 4, 2, 0, 1, 3, 1, 1][i],
      power: [11, 15, 0, 0, 5, 0, 11, 7, 7][i],
      guard: [0, 0, 15, 0, 10, 0, 0, 5, 5][i],
      personaRide: i === 0,
      trigger: i === 4 ? "Front" : undefined,
      gUnit: i === 1 || i === 2,
      gb: i === 1 ? 8 : undefined,
      drive: i === 1 ? 3 : base.drive,
      skills:
        i === 8
          ? [
              {
                timing: "ACT",
                effect: "rally",
                text: "Test",
                ...describeSkill(key, 0, "ACT", "rally"),
              },
            ]
          : [],
    };
  }),
);
afterAll(() =>
  examples.forEach((_, i) => {
    delete cards[9101 + i];
  }),
);
export const fixtureDeck = structuredClone(builtins[0]);
fixtureDeck.ride[1] = 9109;
fixtureDeck.g = [9102, 9103, 9103];
export function practice(key: number, seed: number) {
  if (key) return exercise(key, seed);
  const s = exercise(2, seed);
  const [p, q] = s.players;
  s.exercise = 0;
  s.phase = "ride";
  p.field[1] = ready(labCard(9101, "start"));
  p.history[p.history.length - 1] = p.field[1]!;
  p.deck.unshift(labCard(21, "mate"));
  p.deck.push(labCard(9105, "check"));
  p.field[4] = ready(labCard(42, "base"));
  p.hand = [9101, 9107, 9104, 9106, 47, 9108].map((k, i) =>
    labCard(k, "hand" + i),
  );
  q.hand.push(labCard(53, "heal"));
  for (const [side, player] of s.players.entries()) {
    player.drop.push(player.deck.shift()!);
    player.g = fixtureDeck.g.map((k, i) => ({
      ...labCard(k, "g" + side + i),
      up: false,
    }));
  }
  return s;
}
