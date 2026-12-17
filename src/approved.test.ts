import { expect, it } from "vitest";
import { cards, serial, skillsFor } from "./cards";
import { approvedRows } from "./approved-data";
import { newMatch } from "./session";
import { actor, apply, legal, ready, start } from "./game";

it("covers every approved print with a complete, separate rules entry", () => {
  expect(Object.keys(approvedRows)).toHaveLength(476);
  for (const [id, lines] of Object.entries(approvedRows)) {
    const card = cards[Number(id)];
    expect(card && serial(card.key)).toBe(lines.print);
    expect(card.name).toBe(lines.name);
    expect(card.skills.length, lines.print).toBe(
      lines.text.split(/\n(?=\[)/).length,
    );
    expect(card.skills.every((a) => a.text.trim() && a.zone && a.timing)).toBe(
      true,
    );
  }
});
it("preserves the historical skill list for matches without the new marker", () => {
  const setup = {
    team: "Kagero" as const,
    id: "previous",
    roundTwo: true,
    seed: 42,
  };
  const old = newMatch(setup).state,
    next = newMatch({ ...setup, approvedSet: true }).state;
  expect(old.players[0].approvedSet).toBeFalsy();
  expect(next.players.every((p) => p.approvedSet)).toBe(true);
  expect(skillsFor(cards[2001], true, false)[0].text).toContain("only unit");
  expect(skillsFor(cards[2001], true, true)[0].text).toContain("placed");
});
it("only permits resting allies as Stand trigger targets in new games", () => {
  const s = start("Kagero", 12);
  for (const p of s.players) {
    p.roundTwo = true;
    p.approvedSet = true;
  }
  s.phase = "drive";
  s.attack = {
    from: 1,
    to: 1,
    boost: false,
    damage: 0,
    blocked: false,
    guards: [],
    shield: 0,
    drive: 1,
  };
  s.check = { key: 46, id: "stand" };
  s.steps = [];
  const p = s.players[actor(s)];
  p.field[0] = ready({ key: 41, id: "standing" });
  p.field[2] = { ...ready({ key: 44, id: "rested" }), rest: true };
  expect(legal(s).filter((m) => m.kind === "stand")).toEqual([
    { kind: "stand", slot: 2 },
  ]);
  const next = apply(s, { kind: "stand", slot: 2 });
  expect(next.players[s.active].field[2]).toMatchObject({
    noDrive: true,
    rest: false,
  });
});
