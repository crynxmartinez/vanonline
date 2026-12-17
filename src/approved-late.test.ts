import { expect, it } from "vitest";
import { cards, skillsFor } from "./cards";
import { apply, legal, start, ready, place, type State } from "./game";
import { approvedHook } from "./approved";
import { availability } from "./inspection";

function setup(key = 4) {
  const s = start("Kagero", 123, 0),
    p = s.players[0];
  for (const player of s.players) player.roundTwo = player.approvedSet = true;
  s.turn = 7;
  s.phase = "main";
  p.field = [42, key, 42, 46, 2, 41].map((key, i) =>
    ready({ key, id: "unit" + i }),
  );
  p.field[5]!.approvedData = { stood: true };
  p.hand = [
    { key: 42, id: "a" },
    { key: 46, id: "b" },
  ];
  p.damage = Array.from({ length: 4 }, (_, j) => ({
    key: 42,
    id: "flip" + j,
    up: j !== 3,
  }));
  p.soul = Array.from({ length: 5 }, (_, j) => ({ key: 46, id: "vent" + j }));
  return s;
}
function choose(s: State, ...values: number[]) {
  for (const value of values) s = apply(s, { kind: "pick", value });
  return s;
}
it.each([
  [false, false, 26],
  [true, false, 27],
  [true, true, 29],
] as const)(
  "offers and resolves each BT05 and Extra Booster ACT in its eligible location, personaSet=%s, supportSet=%s",
  (personaSet, supportSet, count) => {
    const list = Object.values(cards).filter(
      (c) =>
        c.key >= 5000 &&
        skillsFor(c, true, true, personaSet, supportSet).some(
          (a) => a.timing === "ACT",
        ),
    );
    expect(list).toHaveLength(count);
    for (const c of list) {
      const a = skillsFor(c, true, true, personaSet, supportSet).find(
        (x) => x.timing === "ACT",
      )!;
      const slot = a.zone === "Persona" ? 1 : 5;
      let s = setup(),
        p = s.players[0];
      for (const player of s.players) {
        player.personaSet = personaSet;
        player.supportSet = supportSet;
      }
      p.field[slot] = ready({ key: c.key, id: "ability" });
      if (c.key === 6017) {
        p.soul = [6001, 6003, 6020].map((key, i) => ({
          key,
          id: "raizer" + i,
        }));
        p.field[0] = ready({ key: 6003, id: "front" });
      }
      if (c.key === 6029) {
        p.field[1] = ready({ key: 5014, id: "persona" });
        p.field[0] = ready({ key: 6030, id: "machining" });
      }
      if (c.key === 5074) p.field[slot]!.rest = true;
      if (c.key === 5075) p.field[0]!.approvedData = { stood: true };
      const move = legal(s).find((m) => m.kind === "skill" && m.slot === slot);
      expect(move, c.name).toBeDefined();
      s = apply(s, move!);
      for (let i = 0; i < 32 && s.steps.length; i++) {
        const pick = legal(s)[0];
        expect(pick, c.name).toBeDefined();
        const n = apply(s, pick);
        expect(apply(s, pick), c.name).toEqual(n);
        s = n;
      }
      expect(s.steps, c.name).toHaveLength(0);
    }
  },
);
it("Spike Bouncer cannot search under grade zero or consume the later hit bonus on placement", () => {
  const s = setup(46),
    p = s.players[0];
  place(s, p, { key: 6035, id: "spike" }, 0);
  const next = choose(s, 0, 0);
  expect(next.steps).toHaveLength(0);
  const u = next.players[0].field[0]!;
  expect(availability(next, u, cards[6035].skills[0])).not.toMatch(
    /Already used/,
  );
  next.phase = "battle";
  next.attack = {
    from: 1,
    to: 1,
    boost: false,
    damage: 0,
    blocked: false,
    guards: [],
    shield: 0,
    drive: 1,
  };
  for (let i = 0; i < 2; i++)
    approvedHook(next, "hit", 0, 1, next.players[0].field[1]!);
  expect(u.bonus).toBe(3);
});
it("Pacifica can use both independent skills, including an on-hit call after the main draw", () => {
  const s = setup(7001);
  let n = choose(
    apply(s, legal(s).find((m) => m.kind === "skill" && m.slot === 1)!),
    0,
  );
  n.phase = "battle";
  n.attack = {
    from: 1,
    to: 1,
    boost: false,
    damage: 0,
    blocked: false,
    guards: [],
    shield: 0,
    drive: 1,
  };
  approvedHook(n, "hit", 0, 1, n.players[0].field[1]!);
  n = choose(n, 0, 1, 0, 0, 0, 0);
  expect(n.steps[0]).toMatchObject({ mode: "library" });
  expect(n.players[0].soul).toHaveLength(2);
});
it("Nemain shares its use indicator across skills and copies", () => {
  const s = setup(),
    p = s.players[0];
  place(s, p, { key: 4003, id: "nemain" }, 0);
  const n = choose(s, 0, 0);
  for (const a of cards[4003].skills)
    expect(availability(n, { id: "second", key: 4003 }, a)).toContain(
      "Condition",
    );
  n.players[0].field[2] = ready({ key: 4003, id: "second" });
  for (const a of cards[4003].skills)
    expect(availability(n, n.players[0].field[2]!, a)).toContain(
      "Already used",
    );
});
