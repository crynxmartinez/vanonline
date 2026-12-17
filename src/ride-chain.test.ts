import { expect, it } from "vitest";
import { apply, legal, ready, start, ride, shuffle, type State } from "./game";
import { compareBattle } from "./battle";
import { approvedHook } from "./approved";
import { cards, skillsFor } from "./cards";
import { project, command } from "../server/projection";
import {
  baseFilters,
  libraryFilters,
  findCards,
  findInLibrary,
} from "./workshop";

const lines = [
  [4026, 4048, 4024, 4001],
  [4031, 4056, 4012, 4004],
  [4037, 4064, 4016, 4005],
  [4039, 4072, 4018, 4006],
  [4041, 4077, 4019, 4008],
  [3039, 3073, 3007, 3006],
  [3037, 3067, 3064, 3018],
  [7015, 7024, 7011, 7002],
];
let seq = 0;
const card = (key: number) => ({ key, id: "copy" + ++seq });
const unit = (k: number) => ready(card(k));
const pick = (s: State, value: number) => apply(s, { kind: "pick", value });
const skip = (s: State) => apply(s, { kind: "skip" });
function board(key: number) {
  const s = start("Kagero", 198, 0);
  s.turn = 7;
  s.phase = "main";
  s.active = 0;
  for (const p of s.players) {
    p.chainSet =
      p.supportSet =
      p.personaSet =
      p.approvedSet =
      p.roundTwo =
        true;
    p.field = [null, unit(key), null, null, null, null];
    p.damage = [];
    p.hand = [];
    p.soul = [];
    p.drop = [];
    p.deck = Array.from({ length: 12 }, () => card(21));
  }
  return s;
}
it("finds Amber Dragon in titles and skill text across library and builder without crossing filters", () => {
  const search = "  AMBER  dragon ";
  const expected = [4006, 4007, 4018, 4039, 4071, 4072, 4073];
  expect(findInLibrary({ ...libraryFilters, search })).toEqual(expected);
  expect(findCards({ ...baseFilters, search })).toEqual(expected);
  expect(findCards({ ...baseFilters, search, grade: "2" })).toEqual(
    expected.filter((k) => cards[k].grade === 2),
  );
  expect(
    findCards({ ...baseFilters, search, nation: "Keter Sanctuary" }),
  ).toEqual([]);
});
it.each(lines)(
  "upgrades exactly the four linked grades starting at %i",
  (zero, one, two, boss) => {
    for (const key of [zero, one, two, boss]) {
      const c = cards[key];
      expect(c.skills).not.toEqual(skillsFor(c, true, true, true, true, false));
      if (key !== zero)
        expect(c.skills.some((a) => a.text.includes(cards[boss].name))).toBe(
          true,
        );
    }
  },
);
it.each(lines)(
  "trades a hand card for the matching boss and recovers that boss on the next ride for %i",
  (zero, one, two, boss) => {
    const s = board(one),
      p = s.players[0];
    p.soul = [card(zero)];
    p.hand = [card(21)];
    p.deck.unshift(card(boss));
    ride(s, p, card(two));
    const paid = s.steps
      .flatMap((x) => (x.kind === "priority" ? x.options : [x]))
      .find((x) => x.kind === "effect" && x.approved?.op === "link.trade");
    expect(paid).toBeDefined();
    // Isolate the rider from unrelated on-place effects.
    s.steps = [paid!];
    const n = pick(s, 0);
    expect(n.players[0].drop[0].key).toBe(21);
    expect(legal(n)).toEqual([{ kind: "pick", value: boss }, { kind: "skip" }]);
    expect(JSON.stringify(project(n, 1))).not.toContain(p.deck[0].id);
    expect(command(n, { kind: "pick", value: boss })).toEqual({
      kind: "pick",
      value: boss,
    });
    const done = pick(n, boss),
      r = done.players[0];
    expect(r.hand.at(-1)!.key).toBe(boss);
    r.drop.push(r.hand.pop()!);
    ride(done, r, card(boss));
    const recover = done.steps
      .flatMap((x) => (x.kind === "priority" ? x.options : [x]))
      .find((x) => x.kind === "effect" && x.approved?.op === "link.recover");
    expect(recover).toBeDefined();
    done.steps = [recover!];
    expect(pick(done, boss).players[0].hand.at(-1)?.key).toBe(boss);
    expect(skip(done).players[0].drop.at(-1)?.key).toBe(boss);
  },
);
it.each(lines.slice(0, 5))(
  "starter %i may fetch the boss instead of its grade two",
  (zero, one, two, boss) => {
    const s = board(zero);
    s.players[0].deck.push(card(two), card(boss));
    ride(s, s.players[0], card(one));
    expect(pick(s, boss).players[0].hand[0].key).toBe(boss);
    expect(pick(s, two).players[0].hand[0].key).toBe(two);
    expect(skip(s).players[0].hand).toHaveLength(1);
  },
);
function use(s: State) {
  const m = legal(s).find((x) => x.kind === "skill" && x.slot === 1)!;
  expect(m).toBeDefined();
  return apply(s, m);
}
it.each([3006, 3018, 4001])(
  "allows a matching copy instead of Flip 2 for %i and keeps other requirements",
  (boss) => {
    const s = board(boss),
      p = s.players[0];
    p.soul = Array.from({ length: 6 }, () => card(21));
    p.hand = [card(42), card(boss)];
    for (const j of [0, 2, 3]) p.field[j] = unit(21);
    const n = use(s);
    expect(legal(n)).toEqual([{ kind: "pick", value: 1 }]);
    const paid = pick(n, 1);
    expect(paid.players[0].drop[0].key).toBe(boss);
    expect(paid.players[0].damage).toHaveLength(0);
    expect(paid.players[0].usedSkills?.length).toBe(1);
    if (boss === 4001)
      expect(paid.steps[0]).toMatchObject({ mode: "retire", remaining: 3 });
    if (boss === 3018) expect(paid.players[0].field[1]!.bonus).toBe(5);
    if (boss === 3006) expect(paid.players[0].hand.length).toBe(3);
    p.damage = [
      { ...card(21), up: true },
      { ...card(22), up: true },
    ];
    const regular = pick(pick(pick(use(s), 0), 0), 1);
    expect(regular.players[0].damage.every((x) => !x.up)).toBe(true);
    expect(regular.players[0].hand.some((x) => x.key === boss)).toBe(true);
  },
);
function combat(boss: number) {
  const s = board(boss),
    p = s.players[0];
  s.phase = "guard";
  p.hand = [card(42), card(boss)];
  p.field[1]!.rest = true;
  s.attack = {
    from: 1,
    to: 1,
    boost: false,
    guards: [],
    drive: 2,
    damage: 0,
    shield: 0,
    blocked: false,
  };
  s.players[1].field[0] = unit(21);
  s.players[1].field[2] = unit(42);
  return s;
}
it("gives Eclipse a two-retire hit with a copy and no face-up damage", () => {
  const s = combat(4006),
    v = s.players[0].field[1]!;
  approvedHook(s, "hit", 0, 1, v);
  approvedHook(s, "close", 0, 1, v);
  const n = pick(pick(pick(pick(s, 3), 1), 0), 2);
  expect(n.players[1].drop.length).toBe(2);
  expect(n.players[0].drop[0].key).toBe(4006);
});
it("Storm keeps the free Critical or pays a copy for both bonuses", () => {
  const s = combat(4004),
    v = s.players[0].field[1]!;
  v.bonus = 8;
  approvedHook(s, "attack", 0, 1, v);
  expect(pick(s, 1).attack!.drive).toBe(2);
  const n = pick(pick(s, 3), 1);
  expect(n.attack!.drive).toBe(3);
  expect(n.attack!.approvedData?.critical).toBe(1);
});
it("Giraffa can pay a copy without losing an Ally, or decline", () => {
  const s = combat(4005);
  approvedHook(s, "attack", 0, 1, s.players[0].field[1]!);
  expect(skip(s).players[0].drop).toHaveLength(0);
  expect(pick(pick(s, 1), 0).players[1].field[0]!.rest).toBe(true);
});
it("Stern needs one Flip and its exact copy to Stand", () => {
  const s = combat(4008);
  const p = s.players[0];
  p.damage = [{ ...card(42), up: true }];
  approvedHook(s, "hit", 0, 1, p.field[1]!);
  const n = pick(pick(s, 1), 0);
  expect(n.players[0].field[1]!.rest).toBe(false);
  expect(n.players[0].damage[0].up).toBe(false);
});

it.each([
  [3037, 3067],
  [3039, 3073],
])(
  "starter %i finds grade one at seventh position only on current rules",
  (zero, one) => {
    for (const active of [false, true]) {
      const s = board(zero),
        p = s.players[0];
      p.chainSet = active;
      p.deck[5] = card(one);
      approvedHook(s, "rideStart", 0, 1, p.field[1]!);
      expect(legal(s).some((m) => m.kind === "pick" && m.value === 6)).toBe(
        active,
      );
    }
  },
);
it("Cadet searches as far as card nine", () => {
  const s = board(7015),
    p = s.players[0];
  p.deck[3] = card(7002);
  p.deck[2] = card(7011);
  ride(s, p, card(7024));
  expect(legal(s)).toEqual([{ kind: "pick", value: 3 }, { kind: "skip" }]);
});
it("Riviere offers both payments after a hit, never charges for declining", () => {
  const s = combat(7002),
    p = s.players[0];
  p.damage = [
    { ...card(21), up: true },
    { ...card(21), up: true },
  ];
  p.field[0] = unit(42);
  s.battles = [
    {
      ...compareBattle(s),
      turn: 7,
      seat: 0,
      logIndex: 0,
      outcome: "Hit",
      stood: false,
    },
  ];
  approvedHook(s, "close", 0, 1, p.field[1]!);
  expect(skip(s).players[0].hand).toHaveLength(2);
  for (const choice of [0, 1]) {
    const n = pick(pick(pick(pick(s, choice), 0), 1), 0).players[0];
    expect(n.damage.filter((c) => !c.up)).toHaveLength(choice + 1);
    expect(n.hand.length).toBe(choice + 1);
    expect(n.field[0]!.bonus).toBe(5);
  }
});
it("does not grant the trade on an unrelated ride, a missing starter, or an old save", () => {
  for (const [starter, next, active] of [
    [4039, 4019, 1],
    [4037, 4018, 1],
    [4039, 4018, 0],
  ]) {
    const s = board(4072),
      p = s.players[0];
    p.chainSet = !!active;
    p.soul = [card(starter)];
    p.hand = [card(42)];
    p.deck.push(card(4006));
    ride(s, p, card(next));
    expect(JSON.stringify(s.steps)).not.toContain("link.trade");
  }
});
it("Amber recovers the exact Eclipse discarded to ride from the Ride Deck", () => {
  let s = board(4039);
  const p = s.players[0];
  p.ride = [4072, 4018, 4006].map(card);
  p.hand = [42, 42, 42].map(card);
  p.deck.unshift(card(4006), card(4006));
  const advance = () => {
    s.phase = "ride";
    s = apply(s, { kind: "ride", id: s.players[0].hand[0].id });
  };
  advance();
  s = pick(s, 4006);
  advance();
  s = pick(pick(s, 0), 4006);
  const first = s.players[0].hand[0];
  expect(first.key).toBe(4006);
  advance();
  expect(s.players[0].drop.at(-1)?.id).toBe(first.id);
  s = pick(s, 4006);
  expect(s.players[0].hand.at(-1)?.id).toBe(first.id);
  expect(s.players[0].field[1]!.key).toBe(4006);
});

it.each([
  [4039, 4072, 4006],
  [7015, 7024, 7002],
])("starter %i draws after shuffling if nothing taken", (zero, one, boss) => {
  for (const hit of [true, false]) {
    const s = board(zero),
      p = s.players[0];
    if (hit) p.deck.push(card(boss));
    const expected = p.deck.slice();
    shuffle(expected, s.seed);
    ride(s, p, card(one));
    const n = s.steps.length ? skip(s) : s;
    expect(n.players[0].hand[0]).toEqual(expected.at(-1));
  }
});
it("shows the full timing clause including quoted commas", () => {
  expect(cards[4072].skills.at(-1)?.when).toContain("Amber Dragon, Dusk");
  expect(cards[4018].skills.at(-1)?.when).toContain("Amber Dragon, Eclipse");
});
it("Stern's original and alternate payments are both legal and decline does not use the skill", () => {
  const s = combat(4008),
    p = s.players[0];
  p.damage = [
    { ...card(42), up: true },
    { ...card(42), up: true },
  ];
  approvedHook(s, "hit", 0, 1, p.field[1]!);
  expect(skip(s).players[0].usedSkills ?? []).toHaveLength(0);
  const cheap = pick(pick(pick(s, 1), 1), 0).players[0];
  expect(cheap.hand).toHaveLength(1);
  expect(cheap.damage[1].up).toBe(true);
  const full = pick(pick(pick(pick(pick(s, 0), 0), 1), 0), 0).players[0];
  expect(full.hand).toHaveLength(0);
  expect(full.damage[1].up).toBe(false);
  expect(full.field[1]!.rest).toBe(false);
});

it("Storm can choose either free effect or both with a copy at 25,000", () => {
  const s = combat(4004),
    v = s.players[0].field[1]!;
  v.bonus = 16;
  approvedHook(s, "attack", 0, 1, v);
  expect(legal(s)).toEqual([1, 2, 3].map((value) => ({ kind: "pick", value })));
  expect(pick(s, 2).attack!.drive).toBe(3);
  expect(pick(s, 2).players[0].hand).toHaveLength(2);
});
it("Giraffa can still Flip and put an Ally into Soul while holding a matching copy", () => {
  const s = combat(4005),
    p = s.players[0];
  p.field[0] = unit(42);
  p.damage = [{ ...card(42), up: true }];
  approvedHook(s, "attack", 0, 1, p.field[1]!);
  const n = pick(pick(pick(s, 0), 0), 0).players[0];
  expect(n.damage[0].up).toBe(false);
  expect(n.soul.at(-1)?.key).toBe(42);
  expect(n.hand).toHaveLength(2);
});
