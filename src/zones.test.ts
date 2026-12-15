import { practice } from "./test-support/mechanics";
import { expect, it } from "vitest";
import { start } from "./game";
import { isSlide, zoneView } from "./zones";

it("keeps each Drop newest first and separate without reordering the pile", () => {
  const s = practice(0, 42);
  for (const id of [0, 1] as const) {
    const original = s.players[id].drop.slice();
    const view = zoneView(s, id, "Drop");
    expect(view.cards).toEqual([...original].reverse());
    expect(view.count).toBe(original.length);
    expect(s.players[id].drop).toEqual(original);
    expect(zoneView(s, id, "Deck")).toEqual({
      cards: [],
      count: s.players[id].deck.length,
    });
  }
});

it("tabs only the five slides and reads public cards from the selected player", () => {
  const s = practice(0, 42);
  for (const zone of ["Deck", "Damage", "Drop", "Guardians", "Fight log"])
    expect(isSlide(zone)).toBe(false);
  for (const zone of ["Order", "Bind", "Soul", "G Zone", "Ride Deck"])
    expect(isSlide(zone)).toBe(true);
  for (const id of [0, 1] as const) {
    const p = s.players[id];
    p.orders.push(p.deck.pop()!);
    p.bound.push(p.deck.pop()!);
    expect(zoneView(s, id, "Order").cards).toEqual(p.orders);
    expect(zoneView(s, id, "Bind").cards).toEqual(p.bound);
    expect(zoneView(s, id, "Soul").cards).toEqual(p.soul);
    expect(zoneView(s, id, "Damage").cards).toEqual(p.damage);
  }
});

it("keeps unplayed rival rides private and the public history distinct from Soul", () => {
  const s = start("Royal Paladin", 42, 0);
  const [me, rival] = s.players;
  expect(zoneView(s, 0, "Ride Deck").cards).toEqual([
    ...me.history,
    ...me.ride,
  ]);
  expect(zoneView(s, 1, "Ride Deck")).toEqual({
    cards: rival.history,
    count: rival.ride.length,
  });
  expect(zoneView(s, 1, "Soul").cards).toEqual([]);
});

it("shows backs without identities for concealed rival cards", () => {
  const s = practice(0, 42);
  const [me, rival] = s.players;
  rival.g[1].up = true;
  rival.damage[0].up = false;
  me.damage[0].up = false;
  expect(zoneView(s, 1, "G Zone")).toEqual({
    cards: [null, rival.g[1], null],
    count: 3,
  });
  expect(zoneView(s, 0, "G Zone").cards).toEqual(me.g);
  expect(zoneView(s, 1, "Damage").cards[0]).toBeNull();
  expect(zoneView(s, 0, "Damage").cards).toEqual(me.damage);
});
