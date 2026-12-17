import { expect, it, vi } from "vitest";
import { policy } from "./ai";
import { actor, apply, legal } from "./game";
import { HandLab } from "./lab-hand";
import { recommendations } from "./recommendations";
import { builtins } from "./workshop";

it("uses the displayed five and selected redraws, then waits for the player's choice", () => {
  const lab = new HandLab(builtins[0], 893);
  lab.toggle(1);
  lab.toggle(4);
  const kept = apply(lab.state, { kind: "redraw", ids: lab.selected });
  const first = apply(kept, { kind: "redraw", ids: [] });
  expect(lab.html()).toContain('data-ui="handPractice:-1"');
  lab.practice(-1);
  expect(lab.state.players[0].hand).toEqual(first.players[0].hand);
  const before = structuredClone(lab.state);
  expect(() => lab.practice(10000)).toThrow();
  lab.practice(legal(lab.state).findIndex(m => m.kind === "ride"));
  expect(lab.state.players[0].drop.length).toBeGreaterThan(0);
  lab.practice(-2);
  expect(lab.state).toEqual(before);
});

it.each(recommendations)("lets the player decide through their third turn · $name", deck => {
  const lab = new HandLab(deck, 7401);
  lab.practice(-1);
  for (let i = 0; i < 250 && lab.state.turn <= 5 && lab.state.phase !== "over"; i++) {
    const s = lab.state;
    expect(actor(s)).toBe(0);
    const move = policy(s, 2, deck.ride[3], "Adaptive");
    const index = legal(s).findIndex(m => JSON.stringify(m) === JSON.stringify(move));
    expect(index).toBeGreaterThanOrEqual(0);
    expect(lab.html()).toContain('data-ui="handPractice:' + index + '"');
    lab.practice(index);
  }
  expect(lab.state.turn).toBe(6);
  expect(lab.html()).toContain("Three turns complete");
  lab.practice(-3);
  expect(lab.state.phase === "over" || actor(lab.state) === 0).toBe(true);
});

it("compares saved lists on the same seeds without changing the hand or writing records", () => {
  const writes = vi.fn();
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: writes });
  try {
    const lab = new HandLab(recommendations[0], 44, [recommendations[1]]);
    const initial = structuredClone(lab.state);
    lab.compare(0, 17);
    const html = lab.html();
    expect(html.match(/seeds 17–116/g)).toHaveLength(2);
    expect(html.match(/Legal starts/g)).toHaveLength(2);
    expect(html.match(/Misses/g)).toHaveLength(2);
    lab.compare(0, 17);
    expect(lab.html()).toBe(html);
    expect(lab.state).toEqual(initial);
    lab.practice(-1);
    lab.practice(0);
    expect(writes).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
