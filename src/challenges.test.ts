import { expect, it } from "vitest";
import { actor, apply, legal, type Move } from "./game";
import { challengeAI, challenges } from "./challenges";

// Replay only legal actions, including every automated check and AI choice.
function play(index: number, ...choices: Partial<Move>[]) {
  const scenario = challenges[index];
  let s = scenario.setup();
  expect(scenario.evaluate(s)).toBe("play");
  expect(s).toEqual(scenario.setup());
  for (let step = 0; step < 80 && scenario.evaluate(s) === "play"; step++) {
    const moves = legal(s);
    if (actor(s) === 1) {
      s = apply(s, challengeAI(index, s));
      continue;
    }
    if (moves.length === 1 && ["collect", "reveal"].includes(moves[0].kind)) {
      s = apply(s, moves[0]);
      continue;
    }
    const choice = choices.shift();
    const next =
      choice &&
      moves.find((m) =>
        Object.entries(choice).every(([k, v]) => Reflect.get(m, k) === v),
      );
    if (!next)
      throw Error(
        JSON.stringify({
          choice,
          available: moves.slice(0, 8),
          steps: s.steps,
        }),
      );
    s = apply(s, next);
  }
  expect(choices).toEqual([]);
  return [scenario.evaluate(s), scenario.bonus(s)];
}

const battle = { kind: "battle" } as const;
const strike = (from: number) =>
  ({ kind: "strike", from, to: 1, boost: false }) as const;
const pick = (value: number) => ({ kind: "pick", value }) as const;
const guard = { kind: "guard" } as const;
const pass = { kind: "pass" } as const;
const draw = [{ kind: "skill", slot: 1 }, pick(0), pick(1), pick(0), pick(0), pick(1), pick(2), pick(2), pick(2)] as const;

it("finishes from four damage in one attack with Gancelot", () => {
  expect(
    play(0, { kind: "skill", effect: "focus" }, battle, strike(1)),
  ).toEqual(["won", true]);
  expect(play(0, battle, { kind: "end" })[0]).toBe("lost");
});
it("defends three attacks at five damage, using Intercept for a spare card", () => {
  expect(
    play(1, guard, pass, guard, { kind: "intercept" }, pass, guard, pass),
  ).toEqual(["won", true]);
  expect(play(1, pass)[0]).toBe("lost");
});
it("calls Dark through Star Call and attacks with Blade before Majesty", () => {
  const dark = challenges[2]
    .setup()
    .players[0].deck.findIndex((c) => c.key === 4024);
  expect(
    play(
      2,
      { kind: "deploy", slot: 4 },
      pick(2),
      pick(0),
      pick(1),
      pick(dark),
      pick(2),
      { kind: "deploy", slot: 0 },
      battle,
      strike(0),
      strike(1),
      pick(0),
      pick(0),
      pick(2),
    ),
  ).toEqual(["won", true]);
  expect(play(2, battle, strike(1))[0]).toBe("lost");
});
it("recovers five cards or six with Tsukuyomi once per turn", () => {
  expect(play(3, ...draw, battle, strike(1))).toEqual(["won", true]);
  expect(play(3, battle, strike(1))).toEqual(["won", false]);
});
it("resolves both simultaneous ride effects in either order", () => {
  expect(play(4, pick(1), pick(1), pick(1), pick(4))).toEqual(["won", true]);
  expect(play(4, pick(0), pick(4), pick(0))).toEqual(["won", false]);
  expect(play(4, pick(1), pick(1), pick(1), { kind: "skip" })[0]).toBe("lost");
});
