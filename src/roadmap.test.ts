import { fixtureDeck } from "./test-support/mechanics";
import { builtins } from "./workshop";
import { expect, it } from "vitest";
import { packs, validate, validateFormat } from "./cards";
import { actor, legal, apply, ready, start, power, type Seat } from "./game";
import { choose, decision } from "./ai";
const royal = "Royal Paladin";
const unit = (key: number, id = "unit") => ready({ key, id });
it("accepts different clans in Main and Ride while rejecting off-nation and unsupported cards", () => {
  const pack = structuredClone(packs[royal]);
  pack.units.find(([k]) => k === 21)![0] = 17;
  expect(() => validate(royal, pack)).not.toThrow();
  pack.units.find(([k]) => k === 17)![0] = 22;
  expect(() => validate(royal, pack)).toThrow(/Main.*Wrong nation/);
  pack.units.find(([k]) => k === 22)![0] = 17;
  expect(() => validateFormat(royal, pack)).not.toThrow();
  pack.units.find(([k]) => k === 17)![0] = 21;
  pack.ride[2] = 17;
  expect(() => validate(royal, pack)).not.toThrow();
  pack.ride[2] = 22;
  expect(() => validate(royal, pack)).toThrow(/Ride.*Wrong nation/);
  expect(() =>
    validate(royal, packs[royal], [
      { clan: royal, name: "Unready", gUnit: true },
    ]),
  ).toThrow(/G.*Unready/);
});
it.each([0, 1] as Seat[])(
  "orders simultaneous triggers and resumes the ride once for seat %i",
  (seat) => {
    let s = start(
      seat ? "Kagero" : royal,
      41,
      seat,
      seat ? [builtins[1], fixtureDeck] : [fixtureDeck, builtins[1]],
    );
    s = apply(s, { kind: "redraw", ids: [] });
    s = apply(s, { kind: "ride", id: s.players[seat].hand[0].id });
    expect(s.steps[0].kind).toBe("priority");
    expect(actor(s)).toBe(seat);
    expect(legal(s)).toHaveLength(2);
    let reverse = apply(s, { kind: "pick", value: 1 });
    expect(reverse.steps[0].kind).toBe("inspire");
    reverse = apply(reverse, { kind: "skip" });
    reverse = apply(reverse, { kind: "skip" });
    expect(reverse.players[seat].soul.length).toBe(1);
    expect(reverse.phase).toBe("main");
    s = apply(s, { kind: "pick", value: 0 });
    s = apply(s, { kind: "pick", value: 3 });
    s = apply(s, { kind: "pick", value: 3 });
    expect(power(s, seat, 3)).toBe(6);
    expect(s.phase).toBe("main");
    expect(s.steps).toHaveLength(0);
    expect(s.players[seat].soul).toHaveLength(0);
    expect(s.players[seat].history).toHaveLength(2);
    expect(s.players[seat].drop.length).toBe(1);
  },
);
it("keeps paid once-per-copy skills through swaps, then clears them at turn end", () => {
  let s = start(royal, 12, 0, [fixtureDeck, builtins[1]]);
  s.phase = "main";
  const p = s.players[0];
  p.field[0] = unit(9109, "a");
  p.field[2] = unit(9109, "b");
  const options = () =>
    legal(s).filter((m) => m.kind === "skill" && m.effect === "rally");
  expect(options()).toHaveLength(0);
  p.damage = [0, 1, 2].map((i) => ({ key: 21, id: "d" + i, up: true }));
  s = apply(s, options()[0]);
  s = apply(s, { kind: "swap", slot: 0 });
  expect(power(s, 0, 3)).toBe(10);
  expect(options().every((m) => m.kind === "skill" && m.slot === 2)).toBe(true);
  s = apply(s, options()[0]);
  expect(options()).toHaveLength(0);
  for (const kind of ["end", "main", "battle", "end", "main"] as const)
    s = apply(s, { kind });
  expect(options()).toHaveLength(2);
  expect(power(s, 0, 3)).toBe(7);
});
it("the bot promotes an attacker, leaves a useful column intact and declines sideways rides", () => {
  const s = start(royal, 0, 0);
  s.turn = 3;
  s.phase = "main";
  const p = s.players[0];
  p.field[1] = unit(21);
  p.hand = [];
  p.field[0] = unit(42, "front");
  p.field[3] = unit(21, "back");
  const m = choose(decision(s));
  expect(m).toEqual({ kind: "swap", slot: 0 });
  expect(choose(decision(apply(s, m))).kind).toBe("battle");
  s.phase = "ride";
  p.field[1] = unit(1);
  p.hand = [unit(1, "copy")];
  expect(choose(decision(s)).kind).toBe("main");
});
it("the bot rides a matching unit in hand instead of discarding a sentinel and respects hidden information", () => {
  const s = start(royal, 11, 0);
  s.phase = "ride";
  s.players[0].hand = [unit(11, "save"), unit(42, "go")];
  const view = decision(s);
  expect(choose(view)).toEqual({ kind: "handRide", id: "go" });
  s.players[1].hand = s.players[1].hand.map((_, i) => unit(15, "private" + i));
  s.players[1].deck.reverse();
  s.players[0].deck.reverse();
  expect(decision(s)).toEqual(view);
});
it("follows a search into a placement ability and pays only chosen copies", () => {
  let s = start(royal, 0, 0);
  s.phase = "main";
  const [p, q] = s.players;
  p.field[1] = unit(1);
  p.deck.push(unit(2, "blade"));
  p.damage = Array.from({ length: 5 }, (_, i) => ({
    key: 45,
    id: "paid-" + i,
    up: true,
  }));
  q.field[2] = unit(22, "victim");
  s = apply(s, {
    kind: "skill",
    effect: "recruit",
    slot: 1,
    target: -1,
    payment: [0, 2, 4],
  });
  s = apply(s, { kind: "pick", value: 2 });
  s = apply(s, { kind: "pick", value: 0 });
  expect(s.steps[0].kind).toBe("retire");
  expect(
    apply(s, { kind: "skip" }).players[0].damage.filter((c) => c.up),
  ).toHaveLength(2);
  s = apply(s, {
    kind: "skill",
    effect: "retire",
    slot: 0,
    target: 2,
    payment: [1, 3],
  });
  expect(s.players[1].field[2]).toBeNull();
  expect(s.steps).toHaveLength(0);
});
it("the selected identical copy is called even if deck order changes", () => {
  const s = start(royal, 0, 0);
  s.phase = "main";
  s.steps = [{ kind: "find", search: "scout" }];
  const choices = legal(s);
  const second = choices.find((m) => m.kind === "pick" && m.copy);
  if (second?.kind !== "pick") throw Error("Missing second copy");
  s.players[0].deck.reverse();
  expect(legal(s)).toEqual(choices);
  const n = apply(apply(s, second), { kind: "pick", value: 0 });
  expect(n.players[0].field[0]?.id).toBe(second.copy);
});
it("lets Aleph spend either named Soul copy, reserving the other", () => {
  const s = start("Kagero", 4, 0);
  s.phase = "main";
  const p = s.players[0];
  p.field[1] = unit(5);
  p.soul = [unit(14, "x"), unit(48, "y"), unit(24, "a"), unit(24, "b")];
  const options = legal(s).filter(
    (m) => m.kind === "skill" && m.effect === "restore",
  );
  expect(options).toHaveLength(2);
  expect(apply(s, options[1]).players[0].soul.map((c) => c.id)).toEqual(["a"]);
});
it("keeps the chosen guardian copy separate from the discarded Heal", () => {
  const s = start("Kagero", 4, 0, [builtins[1], fixtureDeck]);
  s.phase = "battle";
  const [p, q] = s.players;
  p.field[1] = unit(5);
  q.field[1] = unit(9101);
  q.hand = [unit(47, "heal")];
  const battle = apply(s, { kind: "strike", from: 1, to: 1, boost: false });
  const options = legal(battle).filter((m) => m.kind === "gGuard");
  expect(options).toHaveLength(2);
  expect(apply(battle, options[1]).attack?.guards[0].id).toBe(q.g[2].id);
});
