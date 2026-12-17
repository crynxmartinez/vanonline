import { rideLines } from "./ride-lines";
import { it, expect } from "vitest";
import { cards, serial } from "./cards";
import { type State, apply, legal, ready, place, ride, start } from "./game";
import { project } from "../server/projection";

function settle(s: State) {
  for (let n = 0; n < 55; n++) {
    if (
      s.phase === "over" ||
      (!s.steps.length && (s.phase === "main" || s.phase === "battle"))
    )
      return s;
    const options = legal(s);
    const move =
      options.find((m) => m.kind === "pass") ??
      options.find((m) => m.kind !== "skip") ??
      options[0];
    if (!move) throw Error("No move for " + JSON.stringify(s.steps[0]));
    if (s.steps.length) {
      project(s, 0);
      project(s, 1);
    }
    s = apply(s, move);
  }
  throw Error("Pending sequence did not settle");
}
for (const version of ["Historical", "G3", "Support", "Chain"])
  for (const group of [0, 2, 3, 4, 5, 6, 7]) {
    const personaSet = version !== "Historical",
      chainSet = version === "Chain",
      supportSet = chainSet || version === "Support";
    if (chainSet && ![3, 4, 7].includes(group)) continue;
    it(
      version +
        " " +
        "settles sample placement and attack sequences with two projections for set " +
        group,
      () => {
        const errors: string[] = [];
        for (const c of Object.values(cards).filter(
          (x) =>
            (chainSet
              ? rideLines.some((line) => line.some((key) => key === x.key))
              : !personaSet ||
                (supportSet ? [1, 2].includes(x.grade) : x.grade === 3)) &&
            Math.floor(x.key / 1000) === group,
        )) {
          for (const slot of [0, 1]) {
            try {
              let s = start("Royal Paladin", 112, 0);
              s.phase = "main";
              s.turn = 7;
              for (const [id, p] of s.players.entries()) {
                p.approvedSet = p.roundTwo = true;
                if (personaSet) p.personaSet = true;
                if (supportSet) p.supportSet = true;
                if (chainSet) p.chainSet = true;
                p.field = [42, 1, 41, 42, 42, 42].map((key, i) =>
                  ready({ key, id: "field" + id + i }),
                );
                p.damage = [1, 2, 3, 4].map((i) => ({
                  id: "flip" + id + i,
                  key: 42,
                  up: i !== 4,
                }));
                p.hand.push({ key: c.key, id: "copy" + id });
                p.soul = Array.from({ length: 8 }, (_, i) => ({
                  key: 42,
                  id: "vent" + id + i,
                }));
              }
              const source = { id: "sample", key: c.key };
              if (slot === 1) ride(s, s.players[0], source, true);
              else place(s, s.players[0], source, 0, "hand", true);
              s = settle(s);
              if (s.phase === "main") s = apply(s, { kind: "battle" });
              const atk = legal(s).find(
                (m) =>
                  m.kind === "strike" &&
                  m.from === slot &&
                  m.to === 1 &&
                  m.boost,
              );
              if (atk) settle(apply(s, atk));
            } catch (e) {
              errors.push(serial(c.key) + " slot " + slot + " " + String(e));
            }
          }
        }
        expect(errors).toEqual([]);
      },
      60000,
    );
  }
