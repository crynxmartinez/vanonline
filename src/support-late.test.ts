import { it, expect } from "vitest";
import { apply, legal, start, ready, type Move, type State } from "./game";
import {
  hook,
  resolve,
  choices,
  mainMoves,
  activate,
  previewAttack,
} from "./approved-late";

function setup(boss = 5009) {
  const s = start("Royal Paladin", 224, 0);
  s.phase = "battle";
  s.turn = 9;
  s.steps = [];
  let serial = 0;
  const card = (key: number) => ({ key, id: "support-" + ++serial });
  const unit = (key: number, rest = false) => ({ ...ready(card(key)), rest });
  const [p] = s.players;
  for (const player of s.players) {
    player.supportSet =
      player.approvedSet =
      player.personaSet =
      player.roundTwo =
        true;
    player.field = [null, unit(boss), null, null, null, null];
    player.hand = [card(42)];
    player.damage = [{ ...card(42), up: true }];
    player.deck = [card(42), card(42), card(42), card(42)];
    player.soul = [card(42)];
    player.drop = [];
  }
  s.attack = {
    from: 0,
    to: 1,
    boost: false,
    drive: 0,
    damage: 0,
    shield: 0,
    blocked: false,
    guards: [],
  };
  function fire(kind: string, slot = 0) {
    hook(s, kind, 0, slot, p.field[slot]!);
  }
  function pick(...values: (number | "skip")[]) {
    for (const value of values) {
      const e = s.steps.shift();
      if (e?.kind !== "effect")
        throw Error("Missing step for " + String(value));
      expect(choices(s, e), e.approved?.op).toContainEqual(
        value === "skip" ? { kind: "skip" } : { kind: "pick", value },
      );
      resolve(s, e, value === "skip" ? undefined : value);
    }
  }
  function act(slot = 0) {
    const moves: Move[] = [];
    mainMoves(s, moves);
    const m = moves.find((m) => m.kind === "skill" && m.slot === slot);
    if (m?.kind !== "skill")
      throw Error("Missing ACT for " + p.field[slot]?.key);
    activate(s, m, p.field[slot]!);
  }
  return { s, p, card, unit, fire, pick, act };
}

it("upgrades the Iris boost only on a battle deck call and keeps old matches intact", () => {
  const { s, p, unit } = setup();
  p.field[0] = unit(5024);
  p.field[0].approvedData = { origin: "deck", battleCall: true };
  p.field[3] = unit(42);
  expect(previewAttack(s, 0, 1, true)).toBe(5);
  p.supportSet = false;
  expect(previewAttack(s, 0, 1, true)).toBe(3);
});
it("allows Mantis to pay itself to Soul and target a different Machining", () => {
  const { p, unit, pick, act } = setup(5014);
  p.field[0] = unit(6029);
  p.field[2] = unit(6030);
  act();
  pick(2);
  expect(p.soul.at(-1)?.key).toBe(6029);
  expect(p.field[2]?.bonus).toBe(3);
});
it("places restored Arrester into the opposite front circle without a call", () => {
  const { p, unit, fire, pick } = setup(6002);
  p.field[0] = unit(6027);
  const right = (p.field[3] = unit(6028, true));
  fire("placement");
  pick(3);
  expect(p.field[2]).toBe(right);
  expect(p.field[3]).toBeNull();
});
it("lets Felucca counter flip when Pacifica goes to the bottom", () => {
  const { p, unit, card, fire, pick } = setup(7001);
  p.damage[0].up = false;
  p.field[0] = unit(7023);
  p.approvedData = { returned: [p.field[0].id] };
  p.deck.push(card(7001), card(42));
  fire("placement");
  pick(1, 0, 0);
  expect(p.deck[0].key).toBe(7001);
  expect(p.damage[0].up).toBe(true);
});
it("sends Nightmare Painter's Blaster from Drop to Majesty's Soul", () => {
  const { p, unit, card, fire, pick } = setup(5002);
  p.field[0] = unit(5066);
  p.drop = [card(4024)];
  fire("placement");
  pick(1, 0);
  expect(p.soul.at(-1)?.key).toBe(4024);
  expect(p.field[0]?.bonus).toBe(3);
});
it.each([
  [5064, 4001, 5],
  [5070, 4, 3],
  [5081, 3027, 3],
])("a qualifying hand feed on %i awards power", (key, cost, bonus) => {
  const { p, card, unit, fire, pick } = setup(5005);
  p.field[0] = unit(key);
  p.hand = [card(cost)];
  fire("placement");
  if (key === 5064) pick(0);
  pick(0);
  expect(p.field[0]?.bonus).toBe(bonus);
  expect(p.soul.at(-1)?.key).toBe(cost);
});
it.each([
  [5012, 5027, 5012, 0, 2],
  [5015, 5002, 5014, 3, 0],
])(
  "applies the conditional call bonus on %i",
  (key, boss, target, slot, landing) => {
    const { p, card, unit, fire, pick } = setup(boss);
    p.field[slot] = unit(key);
    p.field[slot]!.approvedData = { origin: "hand" };
    p.soul = [card(2), card(4024)];
    p.deck.push(card(target));
    fire("placement", slot);
    pick(0, 4);
    if (key === 5012) pick(landing);
    expect(p.field[landing]).toMatchObject({ key: target, bonus: 3 });
  },
);
it("Glass Beads can draw with no face-up damage after a Persona grade zero call", () => {
  const { p, unit, fire, pick } = setup();
  p.field[0] = unit(5010);
  p.field[2] = unit(46);
  p.supportTurn = { personaZeroCall: true };
  p.damage = [];
  fire("hit");
  pick(2);
  expect(p.deck[0].key).toBe(46);
  expect(p.hand.length).toBe(2);
});
it("Vaha recycles one Drop card for the extra draw after a triple cost", () => {
  const { p, unit, card, fire, pick } = setup(4001);
  p.field[0] = unit(5017);
  p.supportTurn = { tripleCost: true };
  p.drop = [card(5014)];
  fire("hit");
  pick(0, 1, 0);
  expect(p.hand).toHaveLength(3);
  expect(p.deck[0].key).toBe(5014);
});
it("Masquerade stands with a penalty on Majesty's full cost", () => {
  const { p, s, unit, fire, pick } = setup(5002);
  p.field[0] = unit(2);
  p.field[2] = unit(4024);
  p.field[3] = unit(5018, true);
  s.attack!.from = 1;
  fire("attack", 1);
  pick(0, 0, 2);
  expect(p.field[3]).toMatchObject({ rest: false, bonus: -5 });
});
it("Bedivere triggers by name for another column only", () => {
  const { p, s, unit } = setup(5002);
  p.field[0] = unit(5014);
  hook(s, "personaSoul", 0, 3, unit(2));
  expect(p.field[0]?.bonus).toBe(0);
  hook(s, "personaSoul", 0, 2, unit(4024));
  hook(s, "personaSoul", 0, 2, unit(4024));
  expect(p.field[0]?.bonus).toBe(3);
});
it("checks both side columns, then different Tsukuyomi names", () => {
  const { s, p, unit, card } = setup();
  p.field[0] = unit(5025);
  p.field[3] = unit(46);
  p.field[5] = unit(46);
  expect(previewAttack(s, 0, 1, false)).toBe(5);
  p.field[0] = unit(5069);
  p.soul = [3006, 3007, 3073, 42, 42, 42].map(card);
  expect(previewAttack(s, 0, 1, false)).toBe(8);
});
it.each([5029, 5032, 5031])(
  "persists the Mandala name through the next turn for %i",
  (key) => {
    const { p, unit, card, fire, act, pick } = setup(5001);
    p.field[0] = unit(key);
    if (key === 5031) {
      fire("hit");
      pick("skip", 1);
    } else {
      p.deck.push(card(key));
      act();
      pick(0);
      if (key === 5029) pick(4, 2, 1);
    }
    expect(p.field[0]?.approvedData).toMatchObject({
      mandala: true,
      keepMandala: true,
    });
  },
);
it("Million Rat powers the unit in front of the new copy", () => {
  const { p, unit, card, act, pick } = setup(5027);
  p.field[0] = unit(5033);
  p.deck.push(card(5033));
  act();
  pick(0, 4, 3);
  expect(p.field[0]?.bonus).toBe(3);
  expect(p.field[3]?.bottomAtEnd).toBe(true);
});
it("Mithril doubles its bonus only for the last open circle", () => {
  const { p, unit, card, fire, pick } = setup(1);
  p.field[0] = unit(5035);
  for (const j of [2, 3, 4]) p.field[j] = unit(46);
  p.deck.push(card(5018));
  fire("placement");
  pick(5);
  expect(p.field[5]?.bonus).toBe(6);
});
it("Apocalypse Bat can rest another Ally instead of Vent", () => {
  const { s, p, unit, card, fire, pick } = setup(5004);
  p.field[0] = unit(2, true);
  p.field[2] = unit(46);
  p.field[3] = unit(5037, true);
  s.attack!.boost = true;
  p.soul = [card(4001)];
  fire("attack");
  pick(1, 2);
  expect(p.field[2]?.rest).toBe(true);
  expect(p.soul).toHaveLength(1);
  expect(s.attack?.attackBonus).toBe(5);
});
it("Quilt puts Miracle Beauty on the bottom instead of discarding", () => {
  const { s, p, unit, card, fire, pick } = setup(5006);
  p.field[0] = unit(5006);
  p.field[3] = unit(5041);
  s.attack!.boost = true;
  p.drop = [card(5006)];
  fire("hit");
  pick(1, 0);
  expect(p.hand).toHaveLength(2);
  expect(p.deck[0].key).toBe(5006);
});
it("Irminsul may call a grade zero as Rest and count it for its bonus", () => {
  const { p, unit, card, fire, pick } = setup();
  p.field[0] = unit(5045);
  p.field[2] = unit(46);
  p.deck.push(card(46));
  fire("placement");
  pick(3);
  expect(p.field[3]).toMatchObject({ rest: true, key: 46 });
  expect(p.field[0]?.bonus).toBe(5);
});
it.each([5043, 5049])(
  "Gene chain handles the optional grade zero movement or cost on %i",
  (key) => {
    const { p, unit, card, fire, pick } = setup();
    p.field[0] = unit(key);
    p.field[2] = unit(46);
    p.deck.push(card(key === 5043 ? 5022 : 5043));
    fire("hit");
    pick(1, 4, 0);
    if (key === 5043) {
      pick(1, 2, 0);
      expect(p.field[0]?.rest).toBe(false);
      expect(p.damage[0].up).toBe(true);
    } else {
      pick("skip", 2);
      expect(p.field[3]?.key).toBe(46);
      expect(p.field[0]?.rest).toBe(true);
    }
  },
);
it("Caramel moves exactly one grade zero, Lady can buff it after a different grade zero discard", () => {
  const { p, unit, card, pick, act } = setup();
  p.field[0] = unit(5047);
  p.field[2] = unit(46);
  act();
  pick(0, 3);
  expect(p.field[3]?.key).toBe(46);
  p.field[0] = unit(5048);
  p.hand = [card(6020)];
  act();
  pick(0, 3);
  expect(p.field[3]?.bonus).toBe(3);
});
it("Lily can apply +5,000 to a grade zero from deck", () => {
  const { p, s, unit, fire, pick } = setup();
  p.field[0] = unit(46);
  p.field[0].approvedData = { origin: "deck" };
  p.field[3] = unit(5050);
  s.attack!.boost = true;
  fire("attack");
  pick(1);
  expect(s.attack?.attackBonus).toBe(5);
});
it("White Mane may return a copy instead of drawing", () => {
  const { p, unit, fire, pick } = setup(5027);
  p.field[0] = unit(5056);
  p.field[0].approvedData = { origin: "deck", battleCall: true };
  p.field[2] = unit(5056);
  fire("hit");
  pick(2);
  expect(p.hand.at(-1)?.key).toBe(5056);
  expect(p.deck).toHaveLength(4);
});
it("Anthrodroid vents and moves after its Persona stands", () => {
  const { p, unit, fire, pick } = setup(3008);
  p.field[0] = unit(5074, true);
  fire("personaStand", 1);
  pick(0, 4);
  expect(p.field[4]).toMatchObject({ rest: false, key: 5074 });
});
it("Dailady stands the back row instead of powering Enigman", () => {
  const { p, unit, fire, pick } = setup(4027);
  p.field[0] = unit(5076);
  p.field[3] = unit(46, true);
  fire("hit");
  pick(1, 1, 3);
  expect(p.field[3]?.rest).toBe(false);
  expect(p.field[1]?.bonus).toBe(0);
});
it("Rose calls two different grades, allowing Corolla to move and stand", () => {
  const { p, s, card, unit, fire, pick } = setup();
  p.field[0] = unit(5046, true);
  p.hand = [card(5009)];
  p.deck.push(card(5018), card(46));
  s.attack!.from = 1;
  fire("hit", 1);
  pick(0, 0, 4, 2, 4, 3, 2, 4);
  expect(p.field[4]).toMatchObject({ rest: false, key: 5046, bonus: 3 });
  expect(p.field[2]?.bonus).toBe(5);
});
it("Hi-powered Raizer can choose a Battleraizer from Drop with four Raizers in Soul", () => {
  const { p, unit, card, fire, pick } = setup(6001);
  p.field[0] = unit(6003);
  p.soul = [6001, 6003, 6017, 6020].map(card);
  p.drop = [card(6020)];
  fire("placement");
  pick(1, 0);
  expect(p.field[3]?.key).toBe(6020);
  expect(p.soul).toHaveLength(4);
});
it("Raizer Custom pays itself at exactly three Raizers, once by name", () => {
  const { p, unit, card, act, pick, s } = setup(6001);
  p.field[0] = unit(6003);
  p.field[3] = unit(6017);
  p.soul = [6001, 6003, 6020].map(card);
  act(3);
  pick(0);
  expect(p.field[0]?.bonus).toBe(3);
  p.field[3] = unit(6017);
  p.soul.pop();
  const moves: Move[] = [];
  mainMoves(s, moves);
  expect(moves.some((m) => m.kind === "skill" && m.slot === 3)).toBe(false);
});
it("Rocket Hammer Man moves as Rest after choosing Daiyusha", () => {
  const { p, unit, act, pick } = setup(3020);
  p.field[0] = unit(6009);
  act();
  pick(1, 4);
  expect(p.field[4]).toMatchObject({ rest: true, key: 6009 });
});
it("Bellicosity gives a separate bonus after the Persona hits an Ally and Stands", () => {
  const { s, p, unit, fire } = setup(4);
  p.field[0] = unit(6012);
  s.attack!.from = 1;
  s.attack!.to = 2;
  fire("hit", 1);
  fire("stand", 1);
  fire("stand", 1);
  expect(p.field[0]?.bonus).toBe(3);
});
it("Zenon can put declined Galahad into Soul", () => {
  const { p, unit, card, fire, pick } = setup(3018);
  p.field[0] = unit(6014);
  p.field[0].approvedData = { origin: "hand" };
  p.deck.push(card(3018));
  fire("placement");
  pick("skip", 1);
  expect(p.soul.at(-1)?.key).toBe(3018);
});
it("Boomerang's chosen Hornet gains Power and gives it to another Machining on a Persona stand", () => {
  const { p, unit, fire, pick } = setup(6005);
  p.field[0] = unit(6016);
  p.field[2] = unit(6030);
  p.field[3] = unit(6029);
  fire("placement");
  pick(2);
  fire("personaStand", 2);
  pick(3);
  expect(p.field[2]).toMatchObject({ bonus: 3, backAttack: true });
  expect(p.field[3]?.bonus).toBe(3);
});
it("Nitro may keep the remaining card on top when the grades differ", () => {
  const { p, unit, card, fire, pick } = setup(6006);
  p.field[0] = unit(6022);
  p.deck.push(card(7001), card(46));
  fire("placement");
  pick(0, 0);
  expect(p.deck.at(-1)?.key).toBe(7001);
});
it("Starting Presenter allows a top-card decision when skipping the call", () => {
  const { p, s, unit, card, pick } = setup(6017);
  p.deck.push(card(7001), card(46), card(46));
  hook(s, "placement", 0, 1, p.field[1]!, card(6023));
  pick("skip", 1);
  expect(p.deck[0].key).toBe(7001);
});
it.each([6027, 6028])("Fushimi powers %i without four Allies", (key) => {
  const { p, unit, fire, pick } = setup(6002);
  p.field[0] = unit(6026);
  p.field[3] = unit(key);
  fire("placement");
  pick(3);
  expect(p.field[3]).toMatchObject({ backAttack: true, bonus: 3 });
});
it("Seifried's drive call lets Spike Bouncer pay without Vent", () => {
  const { s, p, unit, fire, pick } = setup(2009);
  s.phase = "drive";
  s.attack!.driveCall = 0;
  p.field[0] = unit(6035);
  fire("placement");
  pick(0, 0);
  expect(s.steps[0]).toMatchObject({ mode: "library" });
  expect(p.soul).toHaveLength(1);
});
it.each([5030, 7010, 7025])(
  "the conditional draw on %i allows bottoming instead of discarding",
  (key) => {
    const { s, p, unit, fire, pick } = setup(7003);
    p.field[0] = unit(key === 7025 ? 5018 : key);
    p.field[0].approvedData = {
      origin: "deck",
      personaCall: true,
      mainDeckCall: true,
    };
    p.field[2] = unit(5014);
    p.field[2].approvedData = { origin: "deck" };
    if (key === 7025) {
      p.field[3] = unit(key);
      s.attack!.boost = true;
    }
    fire(key === 7010 ? "placement" : "hit");
    if (key !== 7025) pick(2);
    pick(1, 0);
    expect(p.drop).toHaveLength(0);
    expect(p.deck[0].id).toBeDefined();
    expect(p.deck).toHaveLength(4);
  },
);
it("Lena calls Perle then Perla, resolving both of Perle's skills", () => {
  const { p, unit, fire, pick } = setup(7003);
  p.field[0] = unit(7004);
  p.field[2] = unit(7005);
  p.field[3] = unit(46);
  fire("placement", 1);
  pick(0, 2, 3, 1, 0, 1, 2, 2, 5);
  expect(p.field[2]).toMatchObject({ key: 7005, bonus: 5 });
  expect(p.field[5]?.key).toBe(7004);
});
it("Perla moves to the other front circle after returning Perle", () => {
  const { p, unit, fire, pick } = setup(7003);
  p.field[0] = unit(7005);
  p.field[3] = unit(7004);
  fire("hit");
  pick(0, 3, 2);
  expect(p.field[2]?.key).toBe(7005);
});
it("Lena's triple return enables Rio's Soul cost and Claire's split buff", () => {
  const { p, unit, fire, pick } = setup(7003);
  p.field[0] = unit(7006);
  p.field[2] = unit(5018);
  p.field[3] = unit(46);
  fire("placement", 1);
  pick(0, 2, 3, "skip", 1, 0);
  expect(p.soul).toHaveLength(3);
  expect(p.damage[0].up).toBe(true);
  p.field[0] = unit(7019);
  p.field[2] = unit(5018);
  fire("placement");
  pick(1, 1, 2);
  expect(p.field[1]?.bonus).toBe(13);
  expect(p.field[2]?.bonus).toBe(3);
});
it("Flute needs distinct names at three Allies and Blazer gets the battle bonus", () => {
  const { s, p, unit, fire, pick } = setup(7016);
  p.field[0] = unit(7012);
  p.field[2] = unit(7026);
  p.field[3] = unit(46);
  expect(previewAttack(s, 0, 1, false)).toBe(3);
  fire("placement", 2);
  pick(0);
  expect(p.field[0]?.bonus).toBe(5);
  p.field[3] = unit(7026);
  expect(previewAttack(s, 0, 1, false)).toBe(0);
});
it("Tyrrhenia may return itself after another Ally when Lena is Persona", () => {
  const { s, p, unit, fire, pick } = setup(7003);
  p.field[0] = unit(5018);
  p.field[3] = unit(7013);
  s.attack!.boost = true;
  fire("hit");
  pick(0, 0, 1);
  expect(p.hand.map((x) => x.key)).toEqual([42, 5018, 7013]);
});
it("Sedna can put the discarded Riviere into Soul even if no card was taken", () => {
  const { p, unit, card, fire, pick } = setup(7002);
  p.field[0] = unit(7021);
  p.field[0].approvedData = { origin: "hand" };
  p.hand = [card(7011)];
  fire("placement");
  pick(0, "skip", 1);
  expect(p.soul.at(-1)?.key).toBe(7011);
  expect(p.drop).toHaveLength(0);
});
it("Myrtoa allows only its controller to return a Drop card after a call", () => {
  const { s, p, unit, card, fire, pick } = setup(7001);
  s.players[1].hand = [];
  p.field[0] = unit(7022);
  p.hand = [card(5018)];
  p.drop = [card(5018)];
  fire("placement");
  pick(0, "skip", 0, 2, 0);
  expect(p.field[2]?.rest).toBe(true);
  expect(p.deck[0].key).toBe(5018);
});
it("a battle Riviere ride moves Mermaid Idol as Stand", () => {
  const { p, unit, card, pick, s } = setup(7002);
  p.field[0] = unit(7024, true);
  hook(s, "placement", 0, 1, p.field[1]!, card(7002));
  pick(4);
  expect(p.field[4]).toMatchObject({ key: 7024, rest: false });
});

function playSequence(s: State, ...values: number[]) {
  let result = s;
  for (const value of values) {
    const move = { kind: "pick" as const, value };
    expect(legal(result)).toContainEqual(move);
    result = apply(result, move);
  }
  return result;
}
it("uses the actual Majesty attack window to trigger both conditional Allies", () => {
  const { s, p, unit } = setup(5002);
  s.attack = undefined;
  p.field[0] = unit(2);
  p.field[2] = unit(4024);
  p.field[3] = unit(5014);
  p.field[4] = unit(5018, true);
  const attack = apply(s, { kind: "strike", from: 1, to: 1, boost: false });
  const after = playSequence(attack, 0, 0, 2);
  expect(after.players[0].field[3]?.bonus).toBe(3);
  expect(after.players[0].field[4]).toMatchObject({ rest: false, bonus: -5 });
  expect(playSequence(attack, 0, 0, 2)).toEqual(after);
});
it("uses the actual Machining main ACT to Stand Hornet and give power to Mantis", () => {
  const { s, p, unit } = setup(6005);
  s.attack = undefined;
  s.phase = "main";
  p.field[0] = unit(6030, true);
  p.field[2] = unit(6029);
  const move = legal(s).find((m) => m.kind === "skill" && m.slot === 1)!;
  const after = playSequence(apply(s, move), 0, 0, 0);
  const resolved = playSequence(apply(after, { kind: "skip" }), 2);
  expect(resolved.players[0].field[2]?.bonus).toBe(3);
});
it("clears the retained Mandala name at the end of the opponent's turn", () => {
  const { s, p, unit, act, pick } = setup(5001);
  p.field[0] = unit(5032);
  act();
  pick(0);
  s.attack = undefined;
  const next = apply(s, { kind: "end" });
  expect(next.players[0].field[0]?.approvedData?.mandala).toBe(true);
  next.phase = "battle";
  const own = apply(next, { kind: "end" });
  expect(own.players[0].field[0]?.approvedData?.mandala).toBeFalsy();
});
