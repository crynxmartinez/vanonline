import { describe, expect, it } from "vitest";
import { apply, legal, place, ready, start, type State } from "./game";
import { approvedHook } from "./approved";
import { retire } from "./bt01";

const card = (key: number, id = String(key)) => ({ key, id });
const unit = (key: number, id = String(key)) => ready(card(key, id));
function setup(key: number) {
  const s = start("Royal Paladin", 17, 0);
  s.turn = 5;
  s.phase = "main";
  for (const [i, p] of s.players.entries()) {
    p.approvedSet = p.roundTwo = true;
    p.personaSet = p.supportSet = true;
    p.field = [null, unit(i === 0 ? key : 22, `v${i}`), null, null, null, null];
    p.hand = [card(22, "h" + i), card(23, "j" + i)];
    p.deck = Array.from({ length: 16 }, (_, j) => card(23, `d${i}-${j}`));
    p.damage = Array.from({ length: 4 }, (_, j) => ({
      ...card(23, `f${i}-${j}`),
      up: true,
    }));
    p.soul = Array.from({ length: 6 }, (_, j) => card(23, `s${i}-${j}`));
  }
  return s;
}
function pick(s: State, ...values: number[]) {
  for (const value of values) s = apply(s, { kind: "pick", value });
  return s;
}
function act(s: State, slot = 1, target = -1) {
  return legal(s).find(
    (m) =>
      m.kind === "skill" &&
      m.effect === "approved" &&
      m.slot === slot &&
      m.target === target,
  );
}
function use(s: State, slot = 1, target = -1) {
  return apply(s, act(s, slot, target)!);
}
function strike(s: State, from = 1, boost = false) {
  s.phase = "battle";
  return apply(s, { kind: "strike", from, to: 1, boost });
}

const skip = (s: State) => apply(s, { kind: "skip" });
function event(s: State, kind: string, i: number, prev?: number) {
  approvedHook(
    s,
    kind,
    0,
    i,
    s.players[0].field[i]!,
    prev ? card(prev) : undefined,
  );
  return s;
}
describe("BT03 and BT04 support upgrade", () => {
  it.each([
    [3007, 3006, 3039],
    [3064, 3018, 3037],
  ])("recovers a specific starter once for %i", (key, persona, starter) => {
    const s = setup(persona),
      p = s.players[0];
    p.drop.push(card(starter), card(starter, "second"));
    place(s, p, card(key), 0);
    const x = pick(s, starter);
    expect(x.players[0].soul.at(-1)?.key).toBe(starter);
    place(x, x.players[0], card(key, "copy"), 2);
    expect(x.steps).toHaveLength(0);
  });
  it.each([
    [4016, 4005],
    [4018, 4006],
  ])("draws and fills a missing Soul link for %i", (key, persona) => {
    const s = setup(persona),
      p = s.players[0];
    p.field[0] = unit(key);
    const x = use(s, 0);
    expect(x.players[0].soul.at(-1)?.key).toBe(key);
    expect(x.players[0].hand).toHaveLength(3);
    x.players[0].field[2] = unit(key, "copy");
    expect(act(x, 2)).toBeUndefined();
  });
  it.each([
    [3014, 3028, 5],
    [4012, 4056, 3],
  ])(
    "pays self to grant Power to a matching Ally for %i",
    (key, target, amount) => {
      const s = setup(4004),
        p = s.players[0];
      p.field[0] = unit(key);
      p.field[2] = unit(target);
      const x = pick(use(s, 0), 2);
      expect(x.players[0].soul.at(-1)?.key).toBe(key);
      expect(x.players[0].field[2]?.bonus).toBe(amount);
    },
  );
  it("Vanilla inspects the top only while alone", () => {
    const s = setup(22),
      p = s.players[0];
    p.field[0] = unit(3074);
    const x = pick(use(s, 0), 1);
    expect(x.players[0].deck[0].id).toBe(p.deck.at(-1)?.id);
    p.field[2] = unit(23);
    expect(act(s, 0)).toBeUndefined();
  });
  it("Stil Vampir replaces retirement with Soul or Rest", () => {
    const s = setup(3001),
      [p, q] = s.players;
    q.field[0] = unit(22);
    place(s, p, card(3010), 0);
    const x = pick(s, 1, 0, 0, 1);
    expect(x.players[1].soul.at(-1)?.key).toBe(22);
    x.players[1].field[2] = unit(3037);
    place(x, x.players[0], card(3026), 2);
    const y = pick(x, 1, 2, 1);
    expect(y.players[1].field[2]?.rest).toBe(true);
    expect(y.players[0].soul).toHaveLength(8);
  });
  it("Alluring Succubus may put Sieger into Soul instead of taking a grade 3", () => {
    const s = setup(3009),
      p = s.players[0];
    p.field[0] = unit(3024);
    p.deck.push(card(3022));
    const x = pick(use(s, 0), 0, 0);
    expect(x.players[0].soul.at(-1)?.key).toBe(3022);
    expect(x.players[0].hand).toHaveLength(2);
  });
  it.each([
    [4048, 1, 5004],
    [4056, 1, 4027],
    [4077, 4008, 4076],
  ])("chain alternate search for %i", (key, persona, found) => {
    const s = setup(persona),
      p = s.players[0];
    p.deck.push(card(found));
    p.hand.push(card(1));
    place(s, p, card(key), 0, "hand");
    const x = pick(s, 2, found);
    expect(x.players[0].hand.at(-1)?.key).toBe(found);
  });
  it("Daylight can discard Dusk as the named exception and move that copy after search", () => {
    const s = setup(4006),
      p = s.players[0];
    p.hand = [card(4018), card(4016)];
    p.deck.push(card(4006, "deck"));
    place(s, p, card(4072), 0);
    expect(legal(s)).toEqual([{ kind: "pick", value: 0 }, { kind: "skip" }]);
    const x = pick(s, 0, 4006, 4018);
    expect(x.players[0].soul.at(-1)?.key).toBe(4018);
    expect(x.players[0].drop).toHaveLength(0);
  });
  it("Blaster Dark uses Vent alone only when placed from deck", () => {
    const s = setup(5002),
      [p, q] = s.players;
    p.damage = [];
    p.soul = [card(2)];
    q.field[0] = unit(42);
    place(s, p, card(4024), 0);
    const x = pick(s, 3, 0, 0);
    expect(x.players[1].field[0]).toBeNull();
    expect(x.players[0].soul).toHaveLength(0);
  });

  it("respects archived matches when the support flag is off", () => {
    const s = setup(3006),
      p = s.players[0];
    p.supportSet = false;
    p.drop.push(card(3039));
    p.field[2] = unit(3014);
    place(s, p, card(3007), 0);
    expect(s.steps).toHaveLength(0);
    expect(act(s, 2)).toBeUndefined();
  });
  it("Robert preserves the unchosen Skull Juggler card and can inspect instead of Essence", () => {
    const s = setup(3013),
      p = s.players[0];
    place(s, p, card(3029), 0);
    const x = pick(s, 1, 0);
    expect(x.players[0].deck.at(-1)?.id).toBe(p.deck.at(-1)?.id);
    x.players[0].field[3] = unit(3030);
    const y = pick(strike(x, 0, true), 1, 0);
    expect(y.players[0].soul).toHaveLength(7);
    expect(y.players[0].deck).toEqual(x.players[0].deck);
  });
  it.each([
    [3006, 3073],
    [3018, 3067],
  ])(
    "charges the sixth Soul on a matching boost for %i",
    (persona, booster) => {
      const s = setup(persona),
        p = s.players[0];
      p.soul.pop();
      p.field[4] = unit(booster);
      expect(pick(strike(s, 1, true), 1).players[0].soul).toHaveLength(6);
    },
  );
  it("Faithful Angel and Blue Eye check the card actually put on the bottom", () => {
    for (const key of [3072, 3038]) {
      const s = setup(3006),
        p = s.players[0];
      p.hand.push(card(3007));
      p.field[0] = unit(key === 3072 ? 3072 : 22);
      p.field[3] = unit(3038);
      const x = pick(strike(s, 0, key === 3038), 2);
      expect(x.attack?.attackBonus).toBe(key === 3072 ? 6 : 3);
      if (key === 3038) expect(pick(x, 1).players[0].soul).toHaveLength(7);
    }
  });
  it("Sparksaurus gains the extra Power only for a different circle", () => {
    const s = setup(22),
      p = s.players[0];
    p.deck.push(card(3059, "new"));
    p.field[0] = unit(3059);
    retire(s, p, 0);
    expect(pick(s, 0, 3059, 0).players[0].field[0]?.bonus).toBe(3);
    expect(pick(s, 0, 3059, 2).players[0].field[2]?.bonus).toBe(5);
  });
  it("Amon pays with Aspiration and optionally charges one more", () => {
    const s = setup(3002),
      p = s.players[0];
    p.field[0] = unit(3023);
    const x = pick(use(s), 0, 0);
    expect(pick(x, 1).players[0].soul).toHaveLength(
      skip(x).players[0].soul.length + 1,
    );
  });
  it("Grander refunds a same-column pair, including when Rested first", () => {
    const s = setup(3020),
      p = s.players[0];
    p.field[0] = unit(3080);
    p.field[3] = unit(42);
    p.damage[0].up = false;
    expect(pick(use(s), 0, 3, 0).players[0].damage[0].up).toBe(true);
    expect(pick(use(s), 3, 0, 0).players[0].damage[0].up).toBe(true);
  });
  it("Enigman Rain resting Daisy gives control of the top", () => {
    const s = setup(4027),
      p = s.players[0];
    p.field[3] = unit(3081);
    expect(pick(use(s), 3, 1).players[0].deck[0]).toEqual(p.deck.at(-1));
  });
  it("Vent three grants Dozer power and mass Rest enables Tail Joe", () => {
    const s = setup(4032),
      [p, q] = s.players;
    p.field[0] = unit(3065);
    p.field[3] = unit(4063);
    q.field[0] = unit(42);
    q.field[2] = unit(23);
    const x = pick(use(s), 0, 0, 0, 0, 2);
    expect(x.players[0].field[0]?.bonus).toBe(5);
    expect(x.players[0].field[2]?.key).toBe(4063);
  });
  it("Macha calls from hand as Rest outside her column, then draws", () => {
    const s = setup(4001),
      p = s.players[0];
    p.hand.push(card(42));
    place(s, p, card(4002), 0);
    const x = pick(s, 1, 0, 2, 1, 5);
    expect(x.players[0].field[5]).toMatchObject({ key: 42, rest: true });
    expect(x.players[0].hand).toHaveLength(3);
  });
  it("Cosmo Beak and Twin Order can redirect only their share to Miracle Beauty", () => {
    const s = setup(5006),
      p = s.players[0];
    p.field[2] = unit(5006);
    place(s, p, card(4013), 0);
    const x = pick(s, 0, 2);
    expect(x.players[0].field.map((x) => x?.bonus).slice(0, 3)).toEqual([
      0, 5, 5,
    ]);
    x.players[0].field[0] = unit(4028);
    x.players[0].field[3] = unit(42);
    const y = pick(strike(x, 0, true), 2);
    expect(y.players[0].field[2]?.bonus).toBe(10);
  });
  it("Cosmo Roar can exchange the Storm grant for Enigman Flow", () => {
    const s = setup(4004),
      p = s.players[0];
    p.field[0] = unit(4030);
    p.drop.push(card(4031));
    const x = pick(use(s, 0), 1);
    expect(pick(x, 4031).players[0].soul.at(-1)?.key).toBe(4031);
    expect(skip(x).players[0].field[1]?.bonus).toBe(5);
  });
  it("Arianrhod can recover the exact discarded Dragon instead of a grant", () => {
    const s = setup(5004),
      p = s.players[0];
    p.field[0] = unit(4046);
    p.hand.push(card(4001));
    p.drop.push(card(4001, "other"));
    const x = pick(use(s, 0), 2);
    expect(pick(x, 4001).players[0].soul.at(-1)?.id).toBe("4001");
    expect(pick(skip(x), 1).players[0].field[1]?.bonus).toBe(5);
  });
  it("Pupa falls back to Elite in Drop after finding nothing", () => {
    const s = setup(4005),
      p = s.players[0];
    p.hand.push(card(1));
    p.drop.push(card(4016));
    place(s, p, card(4064), 0);
    expect(pick(s, 2, 4016).players[0].soul.at(-1)?.key).toBe(4016);
  });
  it("Garmore finishes a missing pair, then moves to an open front circle", () => {
    const s = setup(4020),
      p = s.players[0];
    p.field[5] = unit(4081);
    p.deck.push(card(4082));
    place(s, p, card(4042), 0);
    const x = pick(s, 0, 4082, 3, 2);
    expect(x.players[0].field[2]?.key).toBe(4042);
    expect(x.players[0].field[3]?.bonus).toBe(3);
  });
  it("Cerberus moves the other unit in its column only", () => {
    const s = setup(22),
      p = s.players[0];
    p.field[0] = unit(22);
    p.field[2] = unit(23);
    place(s, p, card(3028), 3, "soul");
    expect(legal(s)).toEqual([{ kind: "pick", value: 0 }, { kind: "skip" }]);
    expect(pick(s, 0, 4).players[0].field[4]?.key).toBe(22);
  });
  it("Charon recycles a grade 0 from Drop instead of Vent and Savage Warrior sees a Rested call", () => {
    const s = setup(3004),
      p = s.players[0];
    p.field[2] = unit(3035);
    p.drop.push(card(4031));
    p.damage[0].up = false;
    place(s, p, card(4045), 0, "drop");
    p.field[0]!.rest = true;
    event(s, "restDropCall", 0);
    const x = pick(s, 1, 4031, 0);
    expect(x.players[0].deck[0].key).toBe(4031);
    expect(x.players[0].damage[0].up).toBe(true);
    expect(x.players[0].field[2]?.bonus).toBe(3);
  });
  it("Doranbau powers a remaining Ally when Blaster Dark enters Soul from this column", () => {
    const s = setup(5002),
      p = s.players[0];
    p.field[3] = unit(4047);
    p.field[2] = unit(42);
    approvedHook(s, "personaSoul", 0, 0, card(4024), p.field[1]!);
    expect(pick(s, 2).players[0].field[2]?.bonus).toBe(3);
  });

  it("Gururubau grants another unit Power after a Rested call from Drop", () => {
    const s = setup(22);
    s.players[0].field[0] = unit(4010);
    expect(
      pick(event(s, "restDropCall", 0), 1).players[0].field[1]?.bonus,
    ).toBe(3);
  });
  it("Circle Magus can enter Soul to draw on a small-hand CEO cost", () => {
    const s = setup(6),
      p = s.players[0];
    p.field[0] = unit(3040);
    const x = pick(event(s, "ceoEssence", 1), 1);
    expect(x.players[0].hand).toHaveLength(3);
    expect(x.players[0].soul.at(-1)?.key).toBe(3040);
  });
  it("Persona retire costs keep retirement triggers distinct", () => {
    for (const key of [3034, 4023, 4025]) {
      const s = setup(4001),
        p = s.players[0];
      p.field[0] = unit(key);
      p.field[0].approvedData = { attacked: true };
      p.field[2] = unit(23);
      p.approvedData = { retireSource: p.field[1] };
      retire(s, p, 0);
      if (key === 4025) expect(pick(s, 1).players[0].soul).toHaveLength(7);
      else expect(pick(s, 2).players[0].field[2]?.bonus).toBe(3);
    }
  });
  it("locks Lourdes and both Castle/Beetle upgrades into the declared battle", () => {
    for (const [persona, key, extra] of [
      [22, 3077, 5],
      [5004, 4043, 8],
      [4005, 4062, 8],
    ]) {
      const s = setup(persona),
        [p, q] = s.players;
      p.field[0] = unit(key);
      p.soul.push(card(4001));
      p.approvedData = { personaTargetRetired: true };
      q.field[0] = unit(22);
      q.field[2] = unit(23);
      q.field[3] = unit(22, "extra");
      expect(strike(s, 0).attack?.attackBonus).toBe(extra);
    }
  });
  it("Water Gang and Comrade distinguish simultaneous and individual Stand events", () => {
    const s = setup(4027),
      p = s.players[0];
    p.field[0] = unit(4055);
    p.field[2] = unit(4034);
    p.field[3] = unit(42);
    p.field[3].rest = true;
    event(s, "personaStand", 0);
    event(s, "personaStandPair", 2);
    expect(p.field[0].bonus).toBe(3);
    expect(p.field[2].bonus).toBe(5);
  });
  it("Eisenkugel receives Power when Stern returns a booster", () => {
    const s = setup(4008),
      p = s.players[0];
    p.field[0] = unit(4075);
    p.field[4] = unit(42);
    p.soul.push(card(4019));
    const x = strike(s, 1, true);
    const y = pick(event(x, "close", 1), 1);
    expect(y.players[0].field[0]?.bonus).toBe(5);
    expect(y.players[0].field[4]).toBeNull();
  });
  it("a missed Eclipse attack can fetch and call Lava Arm as Rest", () => {
    const s = setup(4006),
      p = s.players[0];
    p.deck.push(card(4071));
    p.soul.push(card(4018));
    const x = pick(event(strike(s), "close", 1), 0, 0, 2);
    expect(x.players[0].field[2]).toMatchObject({ key: 4071, rest: true });
    expect(x.players[0].hand.some((c) => c.key === 4071)).toBe(false);
  });
  it("Garmore moving Snogal grants a top or bottom decision", () => {
    const s = setup(4020),
      p = s.players[0];
    p.field[4] = unit(4081);
    const x = pick(event(strike(s, 1, true), "close", 1), 3, 1);
    expect(x.players[0].field[3]?.key).toBe(4081);
    expect(x.players[0].deck[0]).toEqual(p.deck.at(-1));
  });
  it("Toolkit Boy can charge the sixth Soul instead of refunding", () => {
    const s = setup(22),
      p = s.players[0];
    p.field[4] = unit(4078);
    p.soul.pop();
    p.damage[0].up = false;
    const x = event(strike(s, 1, true), "hit", 1);
    expect(pick(x, 1).players[0].soul).toHaveLength(6);
    expect(pick(x, 0, 0).players[0].damage[0].up).toBe(true);
  });
  it("Giraffa booster can Vent only to freeze a Rested target", () => {
    const s = setup(22),
      [p, q] = s.players;
    p.field[1] = unit(4016);
    p.field[0] = unit(23);
    p.field[3] = unit(4036);
    q.field[0] = unit(42);
    q.field[2] = unit(23);
    q.field[2].rest = true;
    const x = pick(event(strike(s, 0, true), "hit", 0), 1, 0);
    expect(legal(x)).toEqual([{ kind: "pick", value: 2 }]);
    expect(pick(x, 2).players[1].field[2]?.frozen).toBe(true);
  });
  it("Mirror Demon can move a different Ally after calling a Chimera", () => {
    const s = setup(22),
      p = s.players[0];
    p.field[0] = unit(3015);
    p.field[2] = unit(23);
    p.soul.push(card(3044));
    const x = pick(event(strike(s, 0), "hit", 0), 0, 6, 0, 2, 4);
    expect(x.players[0].field[4]?.key).toBe(23);
    expect(x.players[0].field[0]?.bonus).toBe(3);
  });
  it("Werwolf and Hungry Clown can return to Soul at their respective windows", () => {
    for (const key of [3022, 3051]) {
      const s = setup(3009),
        p = s.players[0];
      p.field[0] = unit(key);
      p.field[0].approvedData = { origin: "soul" };
      const x = pick(event(strike(s, 0), key === 3022 ? "close" : "hit", 0), 1);
      expect(x.players[0].soul.at(-1)?.key).toBe(key);
      if (key === 3051) expect(x.players[0].hand).toHaveLength(3);
    }
  });
  it("Blaukluger and Flame Edge inspect after a qualifying hit", () => {
    for (const key of [4019, 3076]) {
      const s = setup(22),
        p = s.players[0];
      p.field[0] = unit(key);
      p.field[3] = unit(4076);
      p.damage.push({ ...card(42), up: true });
      const x = pick(
        event(strike(s, 0, true), "hit", 0),
        ...(key === 3076 ? [1, 1] : [1]),
      );
      expect(x.players[0].deck[0]).toEqual(p.deck.at(key === 3076 ? -2 : -1));
    }
  });
  it("Red Eye can reveal the remaining trigger to a Standing Persona", () => {
    const s = setup(22),
      p = s.players[0];
    p.field[0] = unit(3071);
    p.deck.push(card(45));
    const x = pick(event(strike(s, 0), "hit", 0), 1, 1);
    expect(x.players[0].field[1]?.bonus).toBe(3);
  });
  it("Heatnail can return to Soul at turn end without shuffling into deck", () => {
    const s = setup(4006),
      p = s.players[0];
    s.phase = "battle";
    p.field[3] = unit(4007);
    p.field[3].recycle = true;
    const x = pick(apply(s, { kind: "end" }), 1);
    expect(x.players[0].soul.at(-1)?.key).toBe(4007);
    expect(x.players[0].deck.some((c) => c.key === 4007)).toBe(false);
  });
});
