import { it, expect } from "vitest";
import {
  actor,
  apply,
  legal,
  ready,
  practice,
  start,
  offense,
  power,
  type Move,
  type State,
} from "./game";
import { cards, info } from "./cards";
import { compareBattle, previewBattle } from "./battle";
import { policy } from "./ai";
import { CardPicker } from "./picker";
import { GuardDraft } from "./match";
let serial = 0;
const card = (key: number) => ({ key, id: "bt-" + ++serial });
const unit = (key: number) => ready(card(key));
function board(key: number) {
  const s = start("Royal Paladin", 17, 0),
    [p, q] = s.players;
  s.phase = "main";
  s.turn = 7;
  p.field[1] = unit(key);
  q.field[1] = unit(21);
  p.damage = Array.from({ length: 5 }, () => ({ ...card(21), up: true }));
  p.soul = Array.from({ length: 8 }, () => card(42));
  p.deck.push(card(21), card(21));
  return s;
}
const pick = (s: State, value: number) => apply(s, { kind: "pick", value });
const times = (s: State, values: number[]) => values.reduce(pick, s);
function act(s: State, slot: number) {
  const move = legal(s).find((m) => m.kind === "skill" && m.slot === slot);
  expect(move).toBeDefined();
  return apply(s, move!);
}
function call(s: State, key: number, slot = 0) {
  const u = card(key);
  s.players[0].hand.push(u);
  return apply(s, { kind: "deploy", id: u.id, slot });
}
function attack(s: State, from = 1, boost = false, to = 1) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to, boost });
}
function hit(s: State) {
  s = apply(s, { kind: "pass" });
  while (s.phase === "drive" && !s.steps.length) s = apply(s, legal(s)[0]);
  return s;
}
const picks = (s: State) =>
  legal(s).flatMap((m) => (m.kind === "pick" ? [m.value] : []));
it("resolves Soul Saver's ride before Main, pays five different Soul cards and prevents repeat targets", () => {
  let s = practice(2004, 5);
  s = apply(s, { kind: "handRide", id: s.players[0].hand[0].id });
  expect(new CardPicker(s).html()).toContain("Vent");
  s = times(s, [0, 0, 0, 0, 0, 0]);
  expect(picks(s)).not.toContain(0);
  s = times(s, [4, 5]);
  expect(s.phase).toBe("main");
  expect(s.players[0].soul).toHaveLength(4);
  for (const i of [0, 4, 5]) expect(s.players[0].field[i]?.bonus).toBe(5);
  s.phase = "battle";
  const m = { kind: "strike" as const, from: 1, to: 1, boost: false };
  expect(previewBattle(s, m).attack).toBe(14);
  expect(compareBattle(apply(s, m)).attack).toBe(14);
  expect(compareBattle(attack(s, 1, false, 0)).attack).toBe(11);
});
it("pays named field costs for a Drop ride and a deck ride", () => {
  const sea = times(act(practice(2002, 7), -2), [4, 5]);
  expect(sea.players[0].field[1]?.key).toBe(2002);
  const fire = practice(2031, 7);
  const r = apply(fire, { kind: "handRide", id: fire.players[0].hand[0].id });
  const search = times(act(r, 1), [4, 5]);
  expect(new CardPicker(search).rows.map((r) => r.card.key)).toEqual([2005]);
  expect(pick(search, 2005).players[0].field[1]?.key).toBe(2005);
});
it("tracks Boost, Soul growth, opposing retirements and a defender refund by copy", () => {
  let s = board(2005);
  s.players[0].field[0] = unit(2016);
  s.players[0].field[3] = unit(2062);
  s.players[0].field[2] = unit(2032);
  const q = s.players[1];
  q.field[1] = unit(4);
  q.field[3] = unit(2034);
  q.damage = [{ ...card(22), up: true }];
  const id = q.field[3]!.id;
  s = pick(act(s, 2), 3);
  expect(actor(s)).toBe(1);
  expect(offense(s, 0, true)).toBe(21);
  expect(power(s, 0, 1)).toBe(14);
  expect(pick(s, 0).players[1].hand.at(-1)?.id).toBe(id);
  s = board(9);
  s.players[0].field[0] = unit(2015);
  s.players[0].field[4] = unit(2028);
  s.players[0].field[5] = unit(2059);
  s = pick(act(s, 5), 0);
  expect(s.players[0].field[0]?.bonus).toBe(6);
  expect(s.players[0].field[4]?.bonus).toBe(3);
});
it("locks separate call destinations and distinct physical copies for Basskirk", () => {
  let s = board(2011);
  s.players[0].drop = [card(38), card(38), card(11), card(2079)];
  s = times(act(s, 1), Array(8).fill(0));
  const g = new CardPicker(s);
  expect(g.rows.map((r) => r.card.key)).toEqual([38, 2079]);
  expect(g.rows[0].moves).toHaveLength(2);
  s = times(s, [38, 0, 38]);
  expect(picks(s)).not.toContain(0);
  s = apply(pick(s, 2), { kind: "skip" });
  const p = s.players[0];
  expect(p.field[0]?.key).toBe(38);
  expect(p.field[2]?.key).toBe(38);
  expect(p.field[0]?.id).not.toBe(p.field[2]?.id);
  expect(p.drop.some((c) => c.key === 38)).toBe(false);
});
it("limits Unite Attacker to the selected top cards and shuffles once after calls", () => {
  let s = board(2021);
  s.players[0].deck.push(card(2001), card(2022), card(75), card(21), card(21));
  s = times(hit(attack(s)), [0, 1, 2, 3, 4, ...Array(8).fill(0), 2]);
  expect(picks(s)).toEqual([75, 2022]);
  s = times(s, [2022, 0, 75, 3]);
  expect(s.players[0].field[0]?.key).toBe(2022);
  expect(s.seed).not.toBe(17);
});
it("calls Seifried's last drive check exactly once before settling", () => {
  let s = board(2009);
  s.players[0].field[4] = unit(75);
  const checked = card(2001);
  s.players[0].deck.push(checked, card(21));
  s = hit(attack(s, 1, true));
  expect(picks(s)).not.toContain(4);
  s = apply(pick(s, 0), { kind: "collect" });
  expect(s.players[0].field[0]?.id).toBe(checked.id);
  expect(s.players[0].hand).not.toContainEqual(checked);
  expect(s.phase).toBe("damage");
  expect(s.battles?.[0].attack).toBe(22);
});
it("keeps the hit visible when Sky Diver leaves the attacking circle", () => {
  let s = board(2021);
  const p = s.players[0];
  p.field[0] = unit(2001);
  p.hand = [card(2022)];
  s = pick(hit(attack(s, 0)), 0);
  expect(compareBattle(s).attacker).toBe("Sky Diver");
  expect(s.players[0].field[0]).toBeNull();
  s = times(s, [0, 0]);
  expect(s.players[0].field[0]?.key).toBe(2022);
  expect(compareBattle(s).attacker).toBe("Sky Diver");
});
it("enforces Silent Tom's grade limit and Blockade's separate intercept restriction", () => {
  const s = board(2006);
  s.players[0].field[0] = unit(2017);
  s.players[1].field[0] = unit(2056);
  s.players[1].hand = [card(12), card(42)];
  expect(legal(attack(s, 0)).filter((x) => x.kind === "guard")).toHaveLength(2);
  s.players[0].field[1] = unit(1);
  const t = attack(s, 0);
  expect(legal(t).filter((x) => x.kind === "guard")).toHaveLength(1);
  const draft = new GuardDraft(t);
  expect(draft.add({ kind: "intercept", slot: 0 }).attack?.shield).toBe(10);
  expect(draft.remove(0).attack?.shield).toBe(0);
  s.players[0].field[1] = unit(2006);
  expect(legal(attack(s)).some((x) => x.kind === "intercept")).toBe(false);
});
it("defers Chappie's search until guard confirmation and sends Battler A into Soul", () => {
  let s = board(9);
  const q = s.players[1];
  q.field[1] = unit(38);
  q.hand = [card(2026), card(2078)];
  q.deck.push(card(2013));
  s = attack(s);
  for (const c of q.hand) s = apply(s, { kind: "guard", id: c.id });
  expect(s.steps).toEqual([]);
  s = apply(s, { kind: "pass" });
  expect(actor(s)).toBe(1);
  expect(picks(s)).toEqual([2013]);
  s = pick(s, 2013);
  expect(s.players[1].drop.at(-1)?.key).toBe(2013);
  while (s.phase === "drive") s = apply(s, legal(s)[0]);
  expect(s.players[1].soul.at(-1)?.key).toBe(2078);
});
it.each([2039, 2080])(
  "retires a buffed unit after it changes columns for %i",
  (k) => {
    let s = board(2011);
    const p = s.players[0];
    p.field[4] = unit(k);
    p.field[0] = unit(38);
    s = pick(act(s, 4), 0);
    expect(power(s, 0, 0)).toBe(14);
    s = apply(s, { kind: "swap", slot: 0 });
    s = apply(apply(s, { kind: "battle" }), { kind: "end" });
    expect(s.players[0].field[3]).toBeNull();
    expect(s.players[0].drop.at(-1)?.key).toBe(38);
  },
);
it("searches only nation-eligible High Beasts, including other clans", () => {
  let s = board(9);
  s.players[0].deck = [card(57), card(2040), card(2030), card(42)];
  s = times(call(s, 2029), [0, 1]);
  expect(picks(s)).toEqual([57, 2030]);
  expect(times(s, [2030, 2]).players[0].field[2]?.key).toBe(2030);
});
it.each([2013, 2050])(
  "revives from Drop with the correct Ally cost for %i",
  (k) => {
    let s = board(2011);
    s.players[0].drop = [card(k)];
    s.players[0].field[3] = unit(2052);
    s.players[0].field[0] = unit(38);
    s = act(s, -2);
    expect(picks(s).includes(3)).toBe(k === 2050);
    expect(times(s, [0, 0]).players[0].field[0]?.key).toBe(k);
  },
);
it.each([2, 3, 4, 5, 6, 7])("offers a legal practice route and AI decisions for each card in catalog group %i", (group) => {
  for (const c of Object.values(cards).filter((c) => Math.floor(c.key / 1000) === group)) {
    let s = practice(c.key, 23);
    const sample = s.players[0].hand[0];
    const action =
      legal(s).find(
        (m) =>
          m.kind === "handRide" &&
          (m.id === sample.id ||
            ([2024, 2035].includes(c.key) &&
              info(s.players[0].hand.find((x) => x.id === m.id)!).grade === 1)),
      ) ??
      legal(s).find(
        (m) => m.kind === "deploy" && m.id === sample.id && m.slot === 2,
      ) ??
      legal(s).find((m) => m.kind === "skill");
    expect(action, c.name).toBeDefined();
    s = apply(s, action!);
    for (let j = 0; j < 65 && s.phase !== "over"; j++) {
      if (s.attack) compareBattle(s);
      const m: Move = policy(s, 1);
      expect(m, info(sample).name).toBeTruthy();
      s = apply(s, m);
    }
  }
}, 30000);

it("chains two summoned Devil Summoners without reserving the same card", () => {
  let s = board(2021);
  s.players[0].deck.push(card(2042), card(2042), card(21), card(21));
  s = times(hit(attack(s)), [
    0,
    1,
    2,
    3,
    4,
    ...Array(8).fill(0),
    2,
    2042,
    0,
    2042,
  ]);
  s.players[0].deck = s.players[0].deck.map((c) =>
    c.key === 2042 ? c : card(2022),
  );
  s = times(s, [2, 3, 4]);
  expect(s.players[0].field[3]?.key).toBe(2022);
  expect(s.players[0].field[4]?.key).toBe(2022);
  expect(s.players[0].field[3]?.id).not.toBe(s.players[0].field[4]?.id);
});
it("Dudley Dan pays from hand and calls only to an open circle", () => {
  const s = board(2009),
    p = s.players[0];
  p.field[4] = unit(2023);
  p.field[0] = unit(2022);
  p.hand = [card(21), card(75)];
  p.deck.push(card(2022));
  let r = times(attack(s, 1, true), [0, 1]);
  expect(picks(r)).toEqual([1]);
  r = times(r, [1, 2022]);
  expect(picks(r)).toEqual([2, 3, 5]);
  expect(pick(r, 2).players[0].field[2]?.key).toBe(2022);
});
it.each([2025, 2033, 2037])(
  "draws after Vent 2 on Ally placement for %i",
  (k) => {
    const s = board(k),
      r = call(s, k);
    expect(apply(r, { kind: "skip" }).players[0].soul).toHaveLength(8);
    const paid = times(r, [0, 0]);
    expect(paid.players[0].hand.length).toBe(s.players[0].hand.length);
    expect(paid.players[0].soul).toHaveLength(6);
  },
);
it("charges, retires and grants power for every retirement in Main", () => {
  const s = board(2005);
  s.players[1].field[0] = unit(21);
  const r = times(act(s, 1), [0, 0, 0, 0, 0, 0]);
  expect(power(r, 0, 1)).toBe(14);
  expect(r.players[1].field[0]).toBeNull();
});
it("gives CoCo an optional two draws and a live Soul condition", () => {
  let s = practice(2007, 1);
  s = apply(s, { kind: "handRide", id: "lab-sample" });
  s = times(s, [1, 2]);
  expect(picks(s)).toEqual([0, 1, 2]);
  s = pick(s, 2);
  expect(s.players[0].hand.length).toBe(7);
  expect(power(s, 0, 1)).toBe(11);
  s.players[0].soul = [];
  expect(power(s, 0, 1)).toBe(14);
});
it("handles Cannon Gear and Dinochaos costs and preserves the original on a rejected play", () => {
  const s = practice(2069, 3),
    r = times(act(s, -1), [4, 0]);
  expect(r.players[0].field[1]?.key).toBe(2069);
  expect(s.players[0].field[0]).toBeTruthy();
  expect(() => pick(act(s, -1), 1)).toThrow();
  const t = board(22);
  t.players[0].field[5] = unit(48);
  const after = pick(call(t, 2070), 5);
  expect(after.players[0].field[5]).toBeNull();
});
it.each([2048, 2074])("Counter Flips the chosen damage only for %i", (k) => {
  let s = board(k);
  s.players[0].field[3] = unit(k);
  s.players[0].damage[2].up = false;
  s.players[0].damage[4].up = false;
  s = act(s, 3);
  expect(picks(s)).toEqual([2, 4]);
  expect(pick(s, 4).players[0].damage.filter((d) => !d.up)).toHaveLength(1);
});
it.each([2003, 2043, 2066, 2051])(
  "pays the attack cost only for one battle for %i",
  (k) => {
    const s = board(k === 2051 ? 2011 : k);
    if (k === 2051) s.players[0].field[4] = unit(k);
    const t = attack(s, 1, k === 2051),
      r = pick(t, k === 2003 || k === 2051 ? 1 : 0);
    expect(compareBattle(r).attack - compareBattle(t).attack).toBe(
      k === 2003 ? 2 : k === 2051 ? 4 : 3,
    );
  },
);
it.each([2010, 2014, 2019])(
  "makes a Sentinel optional with same-nation discard for %i",
  (k) => {
    const s = board(9);
    const q = s.players[1];
    q.field[1] = unit(k);
    q.hand = [card(k), card(k), card(21)];
    const t = attack(s),
      moves = legal(t).filter((m) => m.kind === "sentinel");
    expect(moves).toHaveLength(2);
    expect(apply(t, moves[0]).attack?.blocked).toBe(true);
  },
);
it("runs complete AI matches with legal BT02-heavy decks in both seats", () => {
  const deck = (nation: string, ride: number[], keys: number[]) => ({
    team: "Kagero" as const,
    id: nation,
    name: nation,
    nation,
    ride,
    g: [],
    units: keys.map((k, i): [number, number] => [k, i < 12 ? 4 : 2]),
  });
  const dark = deck(
    "Dark States",
    [2024, 75, 2022, 2009],
    [2045, 2046, 2047, 2048, 2010, 2042, 2023, 2001, 2043, 2044, 2021, 74, 20],
  );
  const sea = deck(
    "Stoicheia",
    [2078, 2050, 2013, 2011],
    [
      2052, 2053, 2054, 2055, 2014, 2003, 2025, 2012, 2051, 2076, 2026, 2002,
      2039,
    ],
  );
  for (let seed = 0; seed < 6; seed++) {
    let s = start("Kagero", seed, seed % 2 ? 1 : 0, [dark, sea]);
    for (let i = 0; i < 700 && s.phase !== "over"; i++) {
      const m = policy(s, seed % 3);
      s = apply(s, m);
      const ids = s.players
        .flatMap((p) => [
          ...p.hand,
          ...p.deck,
          ...p.damage,
          ...p.field,
          ...p.soul,
          ...p.drop,
          ...p.ride,
        ])
        .concat(s.attack?.guards ?? [], s.check ?? null)
        .filter((x) => x !== null)
        .map((c) => c.id);
      if (ids.length !== 108 || new Set(ids).size !== 108)
        throw Error("Card conservation at " + JSON.stringify(m));
    }
    expect(s.winner).toBeDefined();
  }
}, 30000);

it.each([
  [1, 0],
  [9, 3],
])("counts only the start of Main Essence after riding %i", (key, bonus) => {
  const s = board(21);
  s.phase = "ride";
  const p = s.players[0],
    rider = card(key);
  p.hand = [rider];
  p.field[2] = unit(2015);
  const r = apply(s, { kind: "handRide", id: rider.id });
  expect(r.phase).toBe("main");
  expect(r.players[0].field[2]?.bonus).toBe(bonus);
});
it("limits Lion Heat as an Ally to grade 1 or lower, including the other column", () => {
  const s = board(8),
    p = s.players[0];
  p.field[0] = unit(2008);
  p.field[2] = unit(30);
  p.field[5] = unit(60);
  p.field[5].rest = true;
  const t = times(hit(attack(s, 0)), [0, 1]);
  expect(picks(t)).toEqual([5]);
  expect(pick(t, 5).players[0].field[5]?.rest).toBe(false);
});
it("lets the defending player recover Dragon Egg with their own Flip", () => {
  const s = board(9),
    q = s.players[1];
  q.field[1] = unit(4);
  q.field[0] = unit(2035);
  q.damage = [{ ...card(48), up: true }];
  const hitState = hit(attack(s, 1, false, 0));
  expect(hitState.steps[0]?.kind).toBe("sweep");
  const r = apply(hitState, { kind: "skip" });
  expect(actor(r)).toBe(1);
  const t = pick(r, 0);
  expect(t.players[1].hand.at(-1)?.key).toBe(2035);
  expect(t.players[1].damage[0].up).toBe(false);
  expect(actor(t)).toBe(0);
});
