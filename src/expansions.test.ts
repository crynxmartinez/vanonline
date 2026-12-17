import { it, expect } from "vitest";
import { cards, serial } from "./cards";
import {
  practice,
  actor,
  apply,
  legal,
  ready,
  start,
  power,
  type State,
  type Move,
} from "./game";
import {
  findCards,
  baseFilters,
  checkDeck,
  builtins,
  type Deck,
} from "./workshop";
import { policy } from "./ai";
import { tile, sample } from "./visuals";
import { compareBattle } from "./battle";
import { zoneView } from "./zones";
import { groups } from "./picker";

// Base print timings, sorted within each card. A = AUTO, M = ACT, C = CONT.
// Ignore house trigger text and the deck-wide Sentinel reminder.
const timings = {
  BT03: "AM CM A A A CM AA M MM A A A AM C A A A CM A A ACM - C A A A AC - A A C A A - A A A A A A A A A - C - - - A A A - - - - A A A A - - - A AA C A A C - A A A A A - A A - - A - -",
  BT04: "CM A A AC AC CM A AC A A A AC A A A AC A AC AC AC M A - AC A A A - A M A AM A A A A A A A AA A A AC A - M A AC - - - - - A AC AC A - - - - AC C AC A - - - - A AC AC - A AC A AC A - A C AC",
  BT05: "AC AC A ACC ACC A AC AC AC A A A A A A AA A A A A A A AA - A AA AA A - A A A A AM A AA A A A A A A A A A - M M A A - - - - M A - A - - - M A A M A M - A A - M A M - A M A M A A M",
  EB01: "ACCC AC C ACCM A CCM A A M A A A A A M A C - A AA A A A - A A C C A A A - AA AAC A",
  EB02: "AAC AC AC A A A A A A - AC C A AM AA A A A A A - A A AC A A - - - C C C C AM A",
};
it.each(Object.entries(timings))(
  "%s has the expected art, nation, trigger and every base ability timing",
  (set, expected) => {
    const keys = findCards({ ...baseFilters, set });
    expect(keys.length).toBe(set.startsWith("EB") ? 35 : 82);
    expect(expected.split(" ")).toHaveLength(keys.length);
    keys.forEach((k, i) => {
      const c = cards[k],
        html = tile(sample(k), "library");
      expect(serial(k)).toBe(set + "/" + String(i + 1).padStart(3, "0"));
      expect(c.nation).not.toBe("Other");
      expect(html).toContain("card-" + k + ".webp");
      expect(html).toContain("unitFrame");
      expect(html.includes("frameTrigger")).toBe(!!c.trigger);
      expect(c.skills.filter((x) => x.timing === "TRIG").length).toBe(
        +!!c.trigger,
      );
      expect(
        c.previousSkills
          .filter((x) => x.timing !== "TRIG" && x.zone !== "Deck")
          .map((x) => (x.timing === "ACT" ? "M" : x.timing[0]))
          .sort()
          .join("") || "-",
        serial(k),
      ).toBe(expected.split(" ")[i]);
    });
  },
);
let counter = 0;
const card = (key: number) => ({ key, id: "t" + counter++ });
const unit = (key: number) => ready(card(key));
function board(key: number) {
  const s = start("Royal Paladin", 22, 0);
  s.turn = 9;
  s.phase = "main";
  s.players[0].hand = [];
  s.players[1].hand = [];
  s.players[0].field[1] = unit(key);
  s.players[1].field[1] = unit(21);
  s.players[0].damage = Array.from({ length: 5 }, () => ({
    ...card(11),
    up: true,
  }));
  return s;
}
const pick = (s: State, value: number) => apply(s, { kind: "pick", value });
function activate(s: State, i = 1) {
  const m = legal(s).find((m) => m.kind === "skill" && m.slot === i);
  expect(m).toBeTruthy();
  return apply(s, m!);
}
function attack(s: State, from = 1, to = 1) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to, boost: false });
}
function deploy(s: State, k: number, slot = 0) {
  const c = card(k);
  s.players[0].hand.push(c);
  return apply(s, { kind: "deploy", id: c.id, slot });
}
function ride(s: State, k: number) {
  s.phase = "ride";
  const c = card(k);
  s.players[0].hand.push(c);
  return apply(s, { kind: "handRide", id: c.id });
}
it("BT03 pays Flip then lets the opponent choose an Ally for retirement", () => {
  let s = board(3002);
  s.players[0].field[0] = unit(3012);
  s.players[1].field[3] = unit(42);
  s = pick(activate(s), 0);
  expect(actor(s)).toBe(1);
  expect(power(s, 0, 1)).toBe(12);
  s = pick(s, 3);
  expect(s.players[1].drop.at(-1)?.key).toBe(42);
  expect(actor(s)).toBe(0);
});
it("BT03 looks at just five and completes a chain ride without a second normal ride", () => {
  let s = board(3039);
  s.active = 1;
  s.phase = "battle";
  s.players[0].deck.push(...[3073, 42, 42, 42, 42, 3073, 42].map(card));
  s = apply(s, { kind: "end" });
  expect(groups(s).map((g) => g.card.key)).toEqual([3073]);
  s = pick(s, s.players[0].deck.length - 1);
  for (let i = 0; i < 4; i++) s = pick(s, s.players[0].deck.length - 1);
  expect(s.players[0].field[1]!.key).toBe(3073);
  expect(s.phase).toBe("main");
});
it("BT04 requires three distinct sacrifices and spends two face-up damage", () => {
  let s = board(4001),
    p = s.players[0];
  p.soul = [card(4024)];
  for (const i of [0, 2, 3]) p.field[i] = unit(4045);
  s = activate(s);
  for (const i of [2, 3, 0]) s = pick(s, i);
  expect(power(s, 0, 1)).toBe(22);
  expect(s.players[0].field[1]?.critical).toBe(2);
  expect(s.players[0].damage.filter((x) => x.up)).toHaveLength(3);
  expect(s.players[0].drop).toHaveLength(3);
});
it("BT04 Javelin searches the physical grade 2 and reveals it to hand", () => {
  let s = board(4026);
  s.players[0].deck.push(card(4024));
  s = ride(s, 4048);
  expect(groups(s).map((g) => g.card.key)).toEqual([4024]);
  s = pick(s, s.players[0].deck.length - 1);
  expect(s.players[0].hand.at(-1)?.key).toBe(4024);
  expect(power(s, 0, 1)).toBe(8);
});
it("BT05 pays both Blasters for battle Power and keeps live Soul Critical", () => {
  let s = board(5002);
  s.players[0].field[0] = unit(2);
  s.players[0].field[2] = unit(4024);
  s = pick(pick(attack(s), 0), 2);
  expect(compareBattle(s)).toMatchObject({ attack: 23, critical: 2 });
  s.players[0].field[1]!.rest = false;
  delete s.attack;
  expect(power(s, 0, 1)).toBe(13);
});
it("BT05 The End needs a copy and stands only after the paid hit", () => {
  let s = board(5005);
  s.players[0].soul.push(card(4));
  s.players[0].hand = [card(5005), card(4)];
  s.players[0].deck.push(card(22), card(22));
  s = apply(attack(s), { kind: "pass" });
  for (let i = 0; i < 2; i++)
    s = apply(apply(s, { kind: "reveal" }), { kind: "collect" });
  s = pick(pick(s, 2), 3);
  expect(legal(s)).toEqual([{ kind: "pick", value: 0 }]);
  s = pick(s, 0);
  expect(s.players[0].field[1]!.rest).toBe(false);
  expect(s.players[0].drop[0].key).toBe(5005);
});
it("BT05 hides the bound card until the end of turn", () => {
  let s = board(6);
  s.players[0].soul = Array.from({ length: 6 }, () => card(21));
  s.players[1].hand = [card(22)];
  s = deploy(s, 5019);
  expect(zoneView(s, 1, "Bind").cards).toEqual([null]);
  expect(s.players[1].hand).toHaveLength(0);
  s = apply(s, { kind: "battle" });
  s = apply(s, { kind: "end" });
  expect(s.players[1].hand[0].key).toBe(22);
  expect(zoneView(s, 1, "Bind").count).toBe(0);
});
it("EB01 Raizers move into Soul and count both printings", () => {
  let s = board(30),
    p = s.players[0];
  p.soul = [card(6003), card(6017)];
  p.field[0] = unit(32);
  p.field[2] = unit(6020);
  s = ride(s, 6001);
  expect(s.players[0].field[0]).toBeNull();
  expect(compareBattle(attack(s))).toMatchObject({ attack: 21, critical: 2 });
});
it("EB01 Restraint lifts after all three Vent selections", () => {
  let s = board(6004);
  s.players[0].soul = [card(3012), card(3022), card(3024)];
  expect(
    legal({ ...s, phase: "battle" }).some((m) => m.kind === "strike"),
  ).toBe(false);
  s = activate(s);
  for (let i = 0; i < 3; i++) s = pick(s, 0);
  expect(attack(s).phase).toBe("guard");
});
it("EB02 returns Rio and resolves her optional payment", () => {
  let s = board(7011);
  s.players[0].field[0] = unit(7006);
  s = ride(s, 7003);
  expect(s.players[0].hand[0].key).toBe(7006);
  s = pick(s, 3);
  expect(s.players[0].soul).toHaveLength(2);
  expect(s.players[0].hand).toHaveLength(2);
});
it("EB02 permits a complete nation deck but shares the cap on reprints", () => {
  const deck: Deck = {
    ...builtins[0],
    name: "Pearls",
    nation: "Lyrical Monasterio",
    ride: [7015, 7024, 7011, 7002],
    units: [
      ...[
        7027, 7028, 7029, 7031, 7007, 7001, 7004, 7005, 7006, 7012, 7021, 7010,
      ].map((k): [number, number] => [k, 4]),
      [7019, 2],
    ],
  };
  checkDeck(deck);
  const s = start(deck.team, 55, 0, [deck, builtins[1]]);
  expect(s.players[0].deck).toHaveLength(45);
  expect(s.players[0].hand).toHaveLength(5);
  deck.units.pop();
  deck.units.push([2036, 2]);
  expect(() => checkDeck(deck)).toThrow(/copies/);
});
it("completes seeded AI matches across all six nations without a stalled decision", () => {
  const nations = [...new Set(Object.values(cards).map((c) => c.nation))];
  const decks = nations.map((nation) => {
    const all = Object.values(cards).filter(
      (c) => c.nation === nation && c.key >= 3000,
    );
    const ride = [0, 1, 2, 3].map(
      (g) => all.find((c) => c.grade === g && !c.trigger && !c.sentinel)!.key,
    );
    const triggers = ["Draw", "Stand", "Heal", "Critical"].map(
      (t) => all.find((c) => c.trigger === t)!.key,
    );
    const units: Deck["units"] = triggers.map((k) => [k, 4]);
    let left = 34;
    for (const c of all
      .filter((c) => !c.trigger && !c.sentinel && c.grade)
      .sort((a, b) => a.grade - b.grade)) {
      if (left === 0) break;
      const count = Math.min(left, ride.includes(c.key) ? 3 : 4);
      units.push([c.key, count]);
      left -= count;
    }
    const d: Deck = { ...builtins[0], nation, units, ride };
    checkDeck(d);
    return d;
  });
  for (const [i, d] of decks.entries()) {
    let s = start(d.team, 43 + i, 0, [d, decks[(i + 1) % decks.length]]);
    for (let step = 0; step < 1500 && s.phase !== "over"; step++) {
      const m: Move = policy(s, 1);
      s = apply(s, m);
    }
    expect(s.phase, d.nation).toBe("over");
  }
}, 30000);
it("offers all six featured ride setups and enables their signature conditions", () => {
  for (const key of [3006, 4001, 5002, 5005, 6001, 7001]) {
    const initial = practice(key, 11);
    const s = apply(initial, {
      kind: "handRide",
      id: initial.players[0].hand[0].id,
    });
    const p = s.players[0];
    expect(p.field[1]?.key).toBe(key);
    if (key === 3006) expect(power(s, 0, 1)).toBe(11);
    if (key === 4001) expect(power(s, 0, 1)).toBe(12);
    if (key === 5002)
      expect(p.field.map((u) => u?.key)).toEqual(
        expect.arrayContaining([2, 4024]),
      );
    if (key === 5005) {
      expect(power(s, 0, 1)).toBe(13);
      expect(p.hand.some((c) => c.key === key)).toBe(true);
    }
    if (key === 6001)
      expect(compareBattle(attack(s))).toMatchObject({
        attack: 21,
        critical: 2,
      });
    if (key === 7001) expect(power(s, 0, 1)).toBe(14); // 11K Legacy base + 3K from four Allies.
  }
});
it("EB02 limits the search to the chosen number, including zero", () => {
  const s = board(7001);
  s.players[0].field[0] = unit(7034);
  s.players[0].deck.push(card(7001), card(7003), card(7011));
  const look = activate(s, 0);
  expect(legal(look)).toEqual(
    [0, 1, 2, 3, 4, 5].map((value) => ({ kind: "pick", value })),
  );
  expect(groups(pick(look, 2)).map((g) => g.card.key)).toEqual([7003]);
  expect(pick(look, 0).steps).toHaveLength(0);
});
