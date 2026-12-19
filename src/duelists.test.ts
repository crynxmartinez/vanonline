import { expect, it } from "vitest";
import { cards } from "./cards";
import { nations } from "./legacy";
import { duel, scene } from "./test-support/battle-scene";
import { ready } from "./game";
import { duelistNation, expression, verdictFace } from "./duelists";

it("uses only a public Persona, including on a mirrored or restored board", () => {
  for (const nation of Object.keys(nations)) {
    const s = duel();
    const card = Object.values(cards).find(c => c.nation === nation)!;
    s.players[1].field[1] = ready({ key: card.key, id: "public" });
    s.players[1].hand = [];
    s.players[1].deck = [];
    expect(duelistNation(s, 1)).toBe(nation);
    expect(duelistNation(s, 0)).toBe("Keter Sanctuary");
    s.players[1].field[1] = null;
    expect(duelistNation(s, 1)).toBeUndefined();
  }
});

it("stays focused at rest and reacts to the attack, never a forecast", () => {
  expect(expression(duel(), 1)).toBe("focus");
  const [guard] = scene("block");
  expect(expression(guard, 1)).toBe("attack");
  expect(expression(guard, 0)).toBe("pressure");
  guard.attack!.guards = [];
  expect(expression(guard, 0)).toBe("pressure");
  expect(verdictFace(undefined, true)).toBe("attack");
  expect(verdictFace(undefined, false)).toBe("pressure");
});

it("rewards the successful side only on confirmed outcomes", () => {
  for (const outcome of ["Perfect guard", "Blocked", "Hit", "Ally retired"] as const) {
    const hit = outcome === "Hit" || outcome === "Ally retired";
    expect(verdictFace(outcome, true)).toBe(hit ? "confident" : "pressure");
    expect(verdictFace(outcome, false)).toBe(hit ? "pressure" : "confident");
  }
  const s = duel();
  s.phase = "over";
  s.winner = 0;
  expect(expression(s, 0)).toBe("confident");
  expect(expression(s, 1)).toBe("pressure");
});
