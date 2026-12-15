import { practice } from "./test-support/mechanics";
import { expect, it } from "vitest";
import { apply, opening, ready, start } from "./game";
import { cardMotions } from "./motion";

it("tracks each physical copy, ignores menu redraws and pile shuffles", () => {
  const s = practice(2, 5),
    p = s.players[0];
  p.hand.push({ ...p.hand[5], id: "copy" });
  const next = apply(s, { kind: "deploy", id: "copy", slot: 0 });
  next.players[0].deck.reverse();
  expect(cardMotions(s, next).filter((m) => m.kind !== "shift")).toMatchObject([
    { id: "copy", from: { zone: "hand" }, to: { zone: "field", index: 0 } },
  ]);
  expect(cardMotions(next, structuredClone(next))).toEqual([]);
});

it("tracks ride payment, previous Persona and the Ride Deck separately", () => {
  const s = apply(start("Royal Paladin", 30, 0), { kind: "redraw", ids: [] });
  const p = s.players[0];
  const next = apply(s, { kind: "ride", id: p.hand[0].id });
  const moves = cardMotions(s, next);
  expect(moves.filter((m) => m.kind !== "shift")).toHaveLength(3);
  expect(moves).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: p.ride[0].id, kind: "ride" }),
      expect.objectContaining({
        id: p.field[1]!.id,
        to: expect.objectContaining({ zone: "soul" }),
      }),
      expect.objectContaining({
        id: p.hand[0].id,
        to: expect.objectContaining({ zone: "drop" }),
      }),
    ]),
  );
  const call = apply(next, { kind: "pick", value: 3 });
  expect(cardMotions(next, call)).toMatchObject([
    { from: { zone: "soul" }, to: { zone: "field", index: 3 } },
  ]);
});

it("distinguishes a qualifying Persona Ride with a draw from ordinary rides", () => {
  const s = practice(0, 5),
    p = s.players[0];
  const moves = cardMotions(
    s,
    apply(s, { kind: "handRide", id: p.hand[0].id }),
  );
  expect(moves.map((m) => m.kind)).toContain("persona");
  expect(
    moves.some((m) => m.from.zone === "deck" && m.to.zone === "hand"),
  ).toBe(true);
  const ordinary = apply(s, { kind: "handRide", id: p.hand[1].id });
  expect(cardMotions(s, ordinary).map((m) => m.kind)).toContain("ride");
});

it("recognizes calls and superior rides by source even without a dedicated move type", () => {
  for (const source of ["drop", "deck", "bound"] as const) {
    const s = practice(0, 4);
    s.players[0].bound.push(s.players[0].deck.pop()!);
    const next = structuredClone(s),
      p = next.players[0];
    p.field[0] = ready(p[source].pop()!);
    p.soul.push(p.field[1]!);
    p.field[1] = ready(p.deck.pop()!);
    expect(cardMotions(s, next)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "call",
          from: expect.objectContaining({ zone: source }),
        }),
        expect.objectContaining({
          kind: "ride",
          from: expect.objectContaining({ zone: "deck" }),
        }),
      ]),
    );
  }
});

it("rotates attacker and booster and can stand both again", () => {
  const s = apply(apply(practice(0, 5), { kind: "main" }), { kind: "main" });
  const before = apply(s, { kind: "battle" });
  const next = apply(before, { kind: "strike", from: 1, to: 1, boost: true });
  expect(cardMotions(before, next).map((m) => m.kind)).toEqual([
    "rest",
    "rest",
  ]);
  expect(cardMotions(next, before).map((m) => m.kind)).toEqual([
    "stand",
    "stand",
  ]);
});

it("flips only changed damage and preserves the exact copies on restore", () => {
  const s = practice(0, 12),
    after = structuredClone(s);
  for (const i of [0, 2]) after.players[1].damage[i].up = false;
  for (const [a, b] of [
    [s, after],
    [after, s],
  ]) {
    const moves = cardMotions(a, b);
    expect(moves.map((m) => m.kind)).toEqual(["flip", "flip"]);
    expect(moves.map((m) => m.to.index)).toEqual([0, 2]);
    expect(
      moves.every((m) => m.from.seat === 1 && m.from.hidden !== m.to.hidden),
    ).toBe(true);
  }
});

it("does not render hidden card faces or infer transfers from ride history", () => {
  const s = opening("Kagero", 4),
    next = apply(s, { kind: "first", seat: 0 });
  const draws = cardMotions(s, next);
  expect(draws.filter((m) => m.to.seat === 1)).toHaveLength(5);
  expect(draws.filter((m) => m.to.seat === 1).every((m) => !m.face)).toBe(true);
  const changed = structuredClone(next);
  changed.players[0].history.push(...changed.players[0].hand);
  expect(cardMotions(next, changed)).toHaveLength(0);
});

it("returns guards to the original hand when a draft is undone", () => {
  const s = apply(apply(practice(0, 2), { kind: "main" }), { kind: "main" });
  const guard = apply(apply(s, { kind: "battle" }), {
    kind: "strike",
    from: 1,
    to: 1,
    boost: false,
  });
  const paid = apply(guard, { kind: "guard", id: guard.players[1].hand[0].id });
  expect(cardMotions(guard, paid)).toMatchObject([
    {
      from: { zone: "hand", hidden: true },
      to: { zone: "guard", hidden: false },
    },
  ]);
  expect(cardMotions(paid, guard)).toMatchObject([
    { from: { zone: "guard" }, to: { zone: "hand", hidden: true } },
  ]);
});

it("closes hand and damage gaps by instance without moving the entire deck", () => {
  const s = practice(0, 18);
  const next = structuredClone(s);
  const p = next.players[0];
  p.drop.push(p.hand.splice(1, 1)[0], p.damage.shift()!);
  const moves = cardMotions(s, next);
  expect(
    moves
      .filter((m) => m.kind === "shift" && m.to.zone === "damage")
      .map((m) => m.id),
  ).toEqual(p.damage.map((c) => c.id));
  expect(
    moves
      .filter((m) => m.kind === "shift" && m.to.zone === "hand")
      .map((m) => m.id),
  ).toEqual(p.hand.map((c) => c.id));
  expect(moves.filter((m) => m.kind === "move")).toHaveLength(2);
});
