import { it, expect } from "vitest";
import { cards, info, teams, packs } from "./cards";
import {
  apply,
  legal,
  ready,
  start,
  power,
  support,
  offense,
  type State,
} from "./game";
import { GuardDraft } from "./match";
const card = (key: number, id = "test" + key) => ({ key, id });
const unit = (key: number, id?: string) => ready(card(key, id));
function main() {
  const s = start(teams[0], 21, 0);
  s.phase = "main";
  s.turn = 7;
  s.players[0].field[1] = unit(9);
  s.players[1].field[1] = unit(5);
  return s;
}
const localPower = [
  11, 9, 4, 11, 11, 11, 6, 11, 11, 11, 6, 4, 11, 9, 6, 5, 9, 8, 6, 11, 10, 10,
  8, 5, 11, 10, 3, 11, 11, 10, 6, 3, 11, 9, 11, 11, 11, 10, 11, 10, 8, 8, 7, 6,
  5, 5, 5, 8, 7, 6, 5, 5, 5, 8, 6, 5, 5, 5, 9, 8, 7, 7, 5, 5, 5, 8, 6, 8, 7, 5,
  9, 6, 5, 9, 8, 5, 8, 5, 7, 6,
];
it.each(Object.values(cards).filter((c) => c.key <= 80))(
  "checks local stats, grade limits and skill records for $key",
  (c) => {
    expect(c.power).toBe(localPower[c.key - 1]);
    const expectedShield =
      [11, 15, 19].includes(c.key) || c.grade === 3
        ? 0
        : c.grade === 0 && ![45, 51, 57, 58].includes(c.key)
          ? 10
          : 5;
    expect(c.guard).toBe(expectedShield);
    const s = main();
    const p = s.players[0];
    p.hand = [card(c.key)];
    expect(legal(s)).toContainEqual({
      kind: "deploy",
      id: p.hand[0].id,
      slot: 0,
    });
    p.field[1] = unit(3);
    expect(legal(s).some((m) => m.kind === "deploy")).toBe(c.grade === 0);
    expect(legal(s).some((m) => m.kind === "deploy" && m.slot === 1)).toBe(
      false,
    );
    for (const skill of c.skills)
      expect(skill.id.startsWith(c.key + ".")).toBe(true);
  },
);
it("keeps local skill identities unique and identifies both starter lists", () => {
  const ids = Object.values(cards).flatMap((c) => c.skills.map((a) => a.id));
  expect(new Set(ids).size).toBe(ids.length);
  const starters = new Set(
    teams.flatMap((t) => [...packs[t].ride, ...packs[t].units.map(([k]) => k)]),
  );
  expect(
    Object.values(cards)
      .filter((c) => !c.practice)
      .map((c) => c.key),
  ).toEqual([...starters].sort((a, b) => a - b));
  expect(Object.keys(cards)).toHaveLength(476);
});
it.each([43, 49, 61])(
  "cycles a chosen physical copy only while standing for %i",
  (key) => {
    const s = main(),
      p = s.players[0];
    p.field[3] = unit(key);
    p.hand = [card(21, "first"), card(21, "second")];
    const m = legal(s).find(
      (m) => m.kind === "skill" && m.effect === "cycle" && m.target === 1,
    )!;
    const n = apply(s, m);
    expect(n.players[0].drop[0].id).toBe("second");
    expect(n.players[0].hand).toHaveLength(2);
    expect(() => apply(n, m)).toThrow();
  },
);
it.each([
  [44, 2],
  [50, 23],
])("checks named boost and column limits for %i", (key, target) => {
  const s = main(),
    p = s.players[0];
  p.field[3] = unit(key);
  p.field[0] = unit(target);
  expect(support(s, 0)).toBe(10);
  p.field[0] = unit(21);
  expect(support(s, 0)).toBe(6);
  p.field[1] = unit(1);
  p.field[4] = unit(42);
  expect(support(s, 1)).toBe(8);
  p.field[4] = unit(21);
  expect(support(s, 1)).toBe(0);
});
it("keeps Tejas rear targeting in the same column", () => {
  const s = main();
  s.phase = "battle";
  s.players[0].field[0] = unit(23);
  s.players[1].field[3] = unit(48);
  s.players[1].field[4] = unit(49);
  const strikes = legal(s).filter((m) => m.kind === "strike" && m.to >= 3);
  expect(strikes).toEqual([{ kind: "strike", from: 0, to: 3, boost: false }]);
});
it.each([0, 1] as const)(
  "edits guards and resolves both checks for seat %i",
  (seat) => {
    const s = main();
    s.phase = "battle";
    s.active = seat;
    const p = s.players[seat],
      q = s.players[1 - seat];
    p.field[1] = unit(9);
    p.field[4] = unit(42);
    q.field[1] = unit(5);
    q.hand = [card(22), card(24)];
    p.deck.push(card(21, "second"), card(12, "first"));
    const strike = { kind: "strike", from: 1, to: 1, boost: true } as const;
    expect(offense(apply(s, { ...strike, boost: false }), 1, false)).toBe(11);
    const battle = apply(s, strike);
    expect(offense(battle, 1, true)).toBe(19);
    const guards = new GuardDraft(battle);
    guards.add({ kind: "guard", id: q.hand[0].id });
    guards.add({ kind: "guard", id: q.hand[1].id });
    const reduced = guards.remove(0);
    expect(reduced.attack?.shield).toBe(10);
    for (const [state, phase] of [
      [reduced, "damage"],
      [guards.add({ kind: "guard", id: q.hand[0].id }), "battle"],
    ] as const) {
      let n = apply(apply(state, { kind: "pass" }), { kind: "reveal" });
      n = apply(n, { kind: "power", slot: 1 });
      expect(offense(n, 1, true)).toBe(24);
      n = apply(n, { kind: "critical", slot: 1 });
      expect(n.phase).toBe("drive");
      n = apply(apply(n, { kind: "reveal" }), { kind: "collect" });
      expect(n.phase).toBe(phase);
    }
  },
);
it.each(Object.values(cards).filter((c) => !!c.trigger))(
  "resolves $key trigger components once",
  (c) => {
    const s = main();
    s.phase = "drive";
    s.check = card(c.key);
    s.attack = {
      from: 1,
      to: 1,
      boost: false,
      guards: [],
      shield: 0,
      blocked: false,
      drive: 2,
      damage: 0,
    };
    const p = s.players[0];
    p.field[0] = unit(21);
    p.field[0].rest = true;
    p.damage = [{ ...card(21, "damage"), up: true }];
    const boosted = apply(s, { kind: "power", slot: 1 });
    expect(legal(boosted).some((m) => m.kind === "power")).toBe(false);
    const kind = (
      {
        Critical: "critical",
        Draw: "drawTrigger",
        Stand: "stand",
        Heal: "heal",
        Front: "collect",
      } as const
    )[c.trigger!];
    const m = legal(boosted).find((m) => m.kind === kind)!;
    const n = apply(boosted, m);
    expect(n.check).toBeUndefined();
    expect(n.attack?.drive).toBe(1);
    expect(power(n, 0, 1)).toBe(16);
    const out = n.players[0];
    if (kind === "critical") expect(out.field[0]?.critical).toBe(2);
    if (kind === "stand") expect(out.field[0]?.rest).toBe(false);
    if (kind === "drawTrigger") expect(out.hand.length).toBe(p.hand.length + 2);
    if (kind === "heal") {
      expect(out.damage).toHaveLength(0);
      s.players[1].damage = [...p.damage, ...p.damage];
      expect(legal(s).some((m) => m.kind === "heal")).toBe(false);
    }
  },
);
it.each([11, 15, 19])(
  "requires a same-nation Sentinel payment for %i",
  (key) => {
    const s = main();
    s.phase = "battle";
    const p = s.players[1];
    p.field[1] = unit(key, "defender");
    p.hand = [card(key, "guard"), card(key === 15 ? 26 : 48, "wrong")];
    const m = { kind: "strike", from: 1, to: 1, boost: false } as const;
    expect(legal(apply(s, m)).some((o) => o.kind === "sentinel")).toBe(false);
    p.hand = [
      card(key, "guard"),
      card(key === 15 ? 66 : key === 19 ? 42 : 26, "payment"),
    ];
    const battle = apply(s, m);
    expect(
      apply(battle, { kind: "sentinel", id: "guard", discard: "payment" })
        .attack?.blocked,
    ).toBe(true);
  },
);
it("keeps Alfred's bonus across clans and removes it for a different nation", () => {
  const s = main(),
    p = s.players[0];
  p.field[1] = unit(1);
  p.field[2] = unit(42);
  p.hand = [card(26)];
  expect(power(s, 0, 1)).toBe(13);
  expect(
    power(apply(s, { kind: "deploy", id: p.hand[0].id, slot: 2 }), 0, 1),
  ).toBe(13);
  p.field[2] = unit(22);
  expect(power(s, 0, 1)).toBe(11);
});
it("checks both payments, timing and base power on Aleph", () => {
  const s = main(),
    p = s.players[0];
  p.field[1] = unit(5);
  const fury = (s: State) =>
    legal(s).find((m) => m.kind === "skill" && m.effect === "fury");
  p.damage = [11, 12, 13].map((k) => ({ ...card(k), up: true }));
  expect(fury(s)).toBeUndefined();
  p.damage.push({ ...card(14), up: true });
  const n = apply(s, fury(s)!);
  expect(power(n, 0, 1)).toBe(14);
  expect(n.players[0].field[1]?.critical).toBe(2);
  expect(fury(n)).toBeUndefined();
});
