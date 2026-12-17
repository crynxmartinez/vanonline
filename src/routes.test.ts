import { describe, expect, it } from "vitest";
import { compareBattle } from "./battle";
import { info } from "./cards";
import {
  actor,
  apply,
  legal,
  power,
  ready,
  start,
  type Move,
  type State,
} from "./game";
import { recommendations } from "./recommendations";
import { routePosition as currentPosition } from "./routes";

// Replay the pre-workbook command sequences. Current presets run in sandbox.test.ts.
function routePosition(...args: Parameters<typeof currentPosition>) {
  const s = currentPosition(...args);
  for (const p of s.players) {delete p.approvedSet;delete p.personaSet;}
  return s;
}
import { builtins } from "./workshop";

// History, battle records and prompts reference cards already in physical zones.
function inventory(s: State) {
  return s.players.map((p, seat) => {
    const copies = [
      ...p.hand,
      ...p.deck,
      ...p.soul,
      ...p.damage,
      ...p.ride,
      ...p.drop,
      ...p.field,
      ...p.orders,
      ...p.bound,
      ...p.g,
      ...(seat !== s.active ? (s.attack?.guards ?? []) : []),
      ...(s.check && seat === (s.phase === "drive" ? s.active : 1 - s.active)
        ? [s.check]
        : []),
    ];
    return copies.flatMap((c) => (c ? [c.id + ":" + c.key] : [])).sort();
  });
}

function move(s: State, m: Move) {
  const before = inventory(s);
  const next = apply(s, m);
  expect(inventory(next)).toEqual(before);
  return next;
}

const strike = (s: State, boost = false, from = 1, to = 1) =>
  move(s, { kind: "strike", from, to, boost });
const pass = (s: State) => move(s, { kind: "pass" });
const skip = (s: State) => move(s, { kind: "skip" });
const reveal = (s: State) => move(s, { kind: "reveal" });
const collect = (s: State) => move(s, { kind: "collect" });
const check = (s: State) => collect(reveal(s));
const twinDrive = (s: State) => check(check(pass(s)));
function pick(s: State, value: number) {
  expect(actor(s)).toBe(0);
  return move(s, { kind: "pick", value });
}
function values(s: State) {
  return legal(s).flatMap((m) => (m.kind === "pick" ? [m.value] : []));
}
function guard(s: State) {
  expect(actor(s)).toBe(1);
  return move(s, { kind: "guard", id: s.players[1].hand[0].id });
}

it.each([0, 1, 2, 3, 4, 5])(
  "position %i uses both complete lists and a repeatable opening",
  (index) => {
    const d = recommendations[index];
    const s = routePosition(index);
    expect(s).toEqual(routePosition(index));
    expect(s).toMatchObject({ active: 0, phase: "battle", steps: [] });
    expect(inventory(s)).toEqual(
      inventory(start(d.team, s.seed, 0, [d, builtins[1]])),
    );
    for (const p of s.players) {
      expect(p.deck.slice(-3).every((c) => !info(c).trigger)).toBe(true);
      expect(p.history.at(-1)?.id).toBe(p.field[1]?.id);
    }
    expect(s.players[0].field[1]?.key).toBe(d.ride[3]);
    expect(legal(s)).toContainEqual({
      kind: "strike",
      from: 1,
      to: 1,
      boost: false,
    });
  },
);

it("rejects invalid route indices", () => {
  for (const i of [-1, 0.5, NaN, 6])
    expect(() => routePosition(i)).toThrow(RangeError);
});

describe("Stern and Dancing Wolf", () => {
  it("cannot afford two discards from an empty hand after a single drive", () => {
    const s = routePosition(2),
      p = s.players[0];
    p.deck.unshift(...p.hand.splice(0));
    p.field[1]!.singleDrive = true;
    const hit = check(pass(strike(s, true)));
    expect(hit.players[0].hand).toHaveLength(1);
    expect(hit.steps).toEqual([]);
    expect(hit.players[0].damage).toEqual(p.damage);
  });

  it("pays two Flips then two discards for a 19k → 22k column and one remaining drive", () => {
    const initial = routePosition(2);
    const p = initial.players[0];
    expect(p.soul.some((c) => c.key === 4019)).toBe(true);
    expect(p.field[4]?.key).toBe(4076);
    expect(power(initial, 0, 1)).toBe(12);
    expect(power(initial, 0, 4)).toBe(7);
    let s = strike(initial, true);
    expect(compareBattle(s).attack).toBe(19);
    expect(s.attack?.drive).toBe(2);
    s = twinDrive(s);
    expect(s.battles?.at(-1)?.outcome).toBe("Hit");
    expect(s.steps[0]).toMatchObject({
      key: 4008,
      mode: "flip",
      optional: true,
    });
    expect(values(s)).toEqual([0, 1]);
    s = pick(s, 1);
    expect(legal(s)).toEqual([{ kind: "pick", value: 0 }]);
    const snapshot = structuredClone(s);
    expect(() => apply(s, { kind: "pick", value: 1 })).toThrow("Illegal move");
    expect(s).toEqual(snapshot);
    s = pick(s, 0);
    expect(s.players[0].damage.map((d) => d.up)).toEqual([false, false]);
    expect(s.steps[0]).toMatchObject({ mode: "discard", remaining: 2 });
    s = pick(s, 0);
    expect(s.players[0].field[1]?.rest).toBe(true);
    expect(s.players[0].field[4]?.rest).toBe(true);
    s = pick(s, 0);
    expect(s.players[0].drop).toEqual(p.hand.slice(0, 2));
    expect(s.players[0].hand).toHaveLength(p.hand.length);
    expect(s.players[0].field[1]).toMatchObject({
      rest: false,
      singleDrive: true,
    });
    expect(s.players[0].field[4]).toMatchObject({ rest: false, bonus: 3 });
    expect(actor(s)).toBe(1);
    s = strike(check(s), true);
    expect(compareBattle(s).attack).toBe(22);
    expect(s.attack?.drive).toBe(1);
    s = check(pass(s));
    expect(s.steps).toEqual([]);
    expect(s.phase).toBe("damage");
    s = move(check(s), { kind: "end" });
    expect(s.players[0].field[1]?.singleDrive).toBeFalsy();
    expect(s.players[0].field[4]?.bonus).toBe(0);
  });
});

describe.each([
  { title: "The End", index: 1, cost: 2 },
  { title: "Stern", index: 2, cost: 2 },
  { title: "Rose", index: 4, cost: 1 },
  { title: "Riviere", index: 5, cost: 2 },
])("$title on hit", ({ index, cost }) => {
  const attack = (s: State) => strike(s, index === 2);
  function expectUnpaid(s: State, declared: State) {
    expect(s.steps).toEqual([]);
    const p = s.players[0],
      before = declared.players[0];
    expect(p.damage).toEqual(before.damage);
    expect(p.field).toEqual(before.field);
    expect(p.drop).toEqual(before.drop);
    expect(p.hand).toEqual([
      ...before.hand,
      ...before.deck.slice(-2).reverse(),
    ]);
  }

  it("does not prompt after a successful guard", () => {
    const declared = attack(routePosition(index));
    const blocked = twinDrive(guard(declared));
    expect(blocked.battles?.at(-1)?.outcome).toBe("Blocked");
    expect(blocked.phase).toBe("battle");
    expect(blocked.players[1].damage).toHaveLength(0);
    expectUnpaid(blocked, declared);
  });

  it("leaves the attacking column Rested when payment is declined", () => {
    const declared = attack(routePosition(index));
    const hit = twinDrive(declared);
    expect(hit.steps[0]).toMatchObject({
      mode: "flip",
      remaining: cost,
      optional: true,
    });
    const declined = skip(hit);
    expectUnpaid(declined, declared);
    expect(check(declined).players[1].damage).toHaveLength(1);
  });

  it("requires the entire Flip cost before accepting any payment", () => {
    const s = routePosition(index);
    s.players[0].damage.forEach((d, i) => (d.up = i < cost - 1));
    const declared = attack(s),
      hit = twinDrive(declared);
    expect(hit.battles?.at(-1)?.outcome).toBe("Hit");
    expectUnpaid(hit, declared);
    expect(actor(hit)).toBe(1);
  });

  if (index !== 2)
    it("requires another physical copy in hand", () => {
      const s = routePosition(index),
        p = s.players[0];
      expect(p.hand[0].key).toBe(p.field[1]?.key);
      p.deck.unshift(p.hand.shift()!);
      const declared = attack(s);
      expectUnpaid(twinDrive(declared), declared);
    });

  if (index !== 1)
    it("requires a Persona target", () => {
      const declared = strike(routePosition(index), index === 2, 1, 0);
      const hit = twinDrive(declared);
      expect(hit.battles?.at(-1)?.outcome).toBe("Ally retired");
      expectUnpaid(hit, declared);
    });
});

describe("Majesty and Silent Tom", () => {
  function pay(s: State) {
    const declared = strike(s);
    expect(values(declared)).toEqual([2]);
    const blade = pick(declared, 2);
    expect(legal(blade)).toEqual([{ kind: "pick", value: 5 }]);
    const paid = pick(blade, 5);
    expect(paid.players[0].soul.slice(-2).map((c) => c.id)).toEqual(
      [2, 5].map((i) => s.players[0].field[i]?.id),
    );
    expect(compareBattle(paid)).toMatchObject({ attack: 23, critical: 2 });
    return paid;
  }

  it.each([true, false])(
    "restricts grade 0 guards only for Tom (Tom first = %s)",
    (first) => {
      let s = routePosition(0);
      const [grade0, , grade1] = s.players[1].hand;
      function tom(turn: State) {
        const t = strike(turn, true, 0);
        expect(compareBattle(t).attack).toBe(16);
        expect(legal(t)).not.toContainEqual({ kind: "guard", id: grade0.id });
        expect(legal(t)).toContainEqual({ kind: "guard", id: grade1.id });
        return check(pass(t));
      }
      if (first) s = tom(s);
      s = pay(s);
      expect(legal(s)).toContainEqual({ kind: "guard", id: grade0.id });
      s = check(check(twinDrive(s)));
      expect(power(s, 0, 1)).toBe(13);
      if (!first) s = tom(s);
      expect(s.players[1].damage).toHaveLength(3);
      expect(s.players[0].field[2]).toBeNull();
      expect(s.players[0].field[5]).toBeNull();
    },
  );

  it("keeps both payments in Soul if the 23k attack is guarded", () => {
    const s = twinDrive(guard(guard(pay(routePosition(0)))));
    expect(s.battles?.at(-1)?.outcome).toBe("Blocked");
    expect(s.players[0].soul.slice(-2).map((c) => c.key)).toEqual([2, 4024]);
    expect(power(s, 0, 1)).toBe(13);
  });

  it.each([2, 5])("cannot pay with the Ally at slot %i missing", (slot) => {
    const s = routePosition(0),
      p = s.players[0];
    p.hand.push(p.field[slot]!);
    p.field[slot] = null;
    const t = strike(s);
    expect(t.steps).toEqual([]);
    expect(t.players[0].soul).toEqual(p.soul);
    expect(compareBattle(t)).toMatchObject({ attack: 11, critical: 1 });
  });

  it("can decline before moving either Blaster", () => {
    const s = routePosition(0),
      t = skip(strike(s));
    expect(t.players[0].soul).toEqual(s.players[0].soul);
    expect(t.players[0].field[2]).toEqual(s.players[0].field[2]);
    expect(t.players[0].field[5]).toEqual(s.players[0].field[5]);
    expect(compareBattle(t)).toMatchObject({ attack: 11, critical: 1 });
  });
});

it.each([0, 1])(
  "The End Stands on a hit against target %i and retains Twin Drive",
  (to) => {
    const s = routePosition(1),
      p = s.players[0];
    expect(power(s, 0, 1)).toBe(13);
    expect(compareBattle(strike(s, true, 0)).attack).toBe(20);
    const hit = twinDrive(strike(s, false, 1, to));
    const paid = pick(pick(hit, 0), 1);
    expect(legal(paid)).toEqual([{ kind: "pick", value: 0 }]);
    expect(paid.players[0].field[1]?.rest).toBe(true);
    const stood = pick(paid, 0);
    expect(stood.players[0].field[1]?.rest).toBe(false);
    expect(stood.players[0].drop).toEqual([p.hand[0]]);
    expect(stood.players[0].damage.map((d) => d.up)).toEqual([false, false]);
    const next = to === 1 ? check(stood) : stood;
    expect(next.players[1].damage).toHaveLength(to);
    if (to === 0) expect(next.players[1].field[0]).toBeNull();
    expect(strike(next).attack?.drive).toBe(2);
  },
);

describe("Seifried", () => {
  // No payment is printed. A qualifying drive check and an open circle are required.
  const finalCheck = (s: State) => reveal(check(pass(strike(s, true))));
  it.each([false, true])(
    "calls the second check before battle resolution (guarded = %s)",
    (guarded) => {
      let s = strike(routePosition(3), true);
      expect(compareBattle(s).attack).toBe(22);
      if (guarded) s = guard(guard(s));
      s = reveal(pass(s));
      expect(s.steps).toEqual([]);
      s = reveal(collect(s));
      expect(s.check?.key).toBe(2001);
      const copy = s.check!.id;
      expect(values(s)).toEqual([0]);
      s = pick(s, 0);
      expect(s.players[0].field[0]).toBeNull();
      expect(s.battles).toBeUndefined();
      s = collect(s);
      expect(s.battles?.at(-1)?.outcome).toBe(guarded ? "Blocked" : "Hit");
      expect(s.players[0].field[0]).toMatchObject({ id: copy, rest: false });
      expect(s.players[0].hand.map((c) => c.id)).not.toContain(copy);
      expect(legal(guarded ? s : check(s))).toContainEqual({
        kind: "strike",
        from: 0,
        to: 1,
        boost: true,
      });
    },
  );

  it("keeps the checked unit in hand on decline", () => {
    const s = finalCheck(routePosition(3));
    const p = collect(skip(s)).players[0];
    expect(p.hand.at(-1)).toEqual(s.check);
    expect(p.field[0]).toBeNull();
  });

  it("does not offer a replacement when every circle is occupied", () => {
    const s = routePosition(3),
      p = s.players[0];
    p.field[0] = ready(p.hand.shift()!);
    const checked = finalCheck(s);
    expect(checked.steps).toEqual([]);
    expect(collect(checked).players[0].hand.at(-1)).toEqual(checked.check);
  });

  it("cannot call a lower grade even with an open circle", () => {
    const s = routePosition(3),
      deck = s.players[0].deck;
    deck.unshift(...deck.splice(-2, 1));
    const checked = finalCheck(s);
    expect(info(checked.check!).grade).toBe(1);
    expect(checked.steps).toEqual([]);
  });
});

describe("Rose", () => {
  it.each([0, 2])(
    "calls to distinct circles beginning in column %i and shuffles",
    (column) => {
      const s = routePosition(4),
        [copy] = s.players[0].hand;
      const attacked = check(pass(strike(s, true, 0)));
      const hit = twinDrive(strike(attacked));
      const flip = pick(hit, 0);
      expect(values(flip)).toEqual([0]);
      const paid = pick(flip, 0),
        p = paid.players[0];
      expect(p.drop).toEqual([copy]);
      expect(p.damage.map((d) => d.up)).toEqual([false, true]);
      expect(values(paid)).toEqual([0, 1, 2, 3, 4, 5]);
      const look = pick(paid, 5);
      expect(values(look).map((i) => p.deck[i])).toEqual(
        p.deck.slice(-5).reverse(),
      );
      const first = pick(pick(look, p.deck.length - 1), column);
      expect(values(first)).toHaveLength(4);
      const second = pick(first, p.deck.length - 2);
      expect(values(second)).not.toContain(column);
      const called = pick(second, column + 3),
        after = called.players[0];
      expect(after.field[column]).toMatchObject({
        id: p.deck.at(-1)!.id,
        rest: false,
      });
      expect(after.field[column + 3]).toMatchObject({
        id: p.deck.at(-2)!.id,
        rest: false,
      });
      const retired = column === 0 ? [p.field[0]!.id, p.field[3]!.id] : [];
      expect(after.drop.map((c) => c.id)).toEqual([copy.id, ...retired]);
      expect(called.seed).not.toBe(paid.seed);
      expect(called.steps).toEqual([]);
      expect(compareBattle(strike(check(called), true, column)).attack).toBe(
        21,
      );
    },
  );

  it("may decline both calls after looking, but still pays and shuffles", () => {
    const s = routePosition(4);
    const paid = pick(pick(twinDrive(strike(s)), 1), 0);
    const looked = pick(paid, 2);
    expect(values(looked)).toHaveLength(2);
    const stop = skip(looked);
    expect(stop.players[0].field).toEqual(paid.players[0].field);
    expect(stop.players[0].drop).toEqual([s.players[0].hand[0]]);
    expect(stop.seed).not.toBe(paid.seed);
  });
});

describe("Riviere", () => {
  function pay(s: State) {
    const hit = twinDrive(strike(s));
    const paid = pick(pick(hit, 0), 1);
    expect(values(paid)).toEqual([0]);
    return pick(paid, 0);
  }

  it("draws on the final ride only with Mermaid Idol still in Soul", () => {
    for (const linked of [false, true]) {
      const s = routePosition(5),
        p = s.players[0];
      s.phase = "ride";
      p.ride.push(p.history.pop()!);
      p.field[1] = ready(p.soul.pop()!);
      if (!linked) p.drop.push(p.soul.pop()!);
      const next = move(s, { kind: "ride", id: p.hand[1].id });
      expect(next.players[0].hand).toHaveLength(
        p.hand.length - 1 + Number(linked),
      );
      expect(next.players[0].hand.some((c) => c.id === p.deck.at(-1)?.id)).toBe(
        linked,
      );
      expect(power(next, 0, 1)).toBe(12);
    }
  });

  it("gives 5k to each of three different Allies until turn end", () => {
    const s = routePosition(5);
    expect(s.players[0].soul.map((c) => c.key)).toEqual([7015, 7024, 7011]);
    expect(power(s, 0, 1)).toBe(12);
    let t = pay(s);
    expect(t.players[0].drop).toEqual([s.players[0].hand[0]]);
    expect(t.players[0].damage.every((d) => !d.up)).toBe(true);
    for (const slot of [0, 2, 3]) {
      expect(values(t)).not.toContain(1);
      t = pick(t, slot);
      expect(values(t)).not.toContain(slot);
      expect(power(t, 0, slot)).toBe(power(s, 0, slot) + 5);
    }
    expect(t.steps).toEqual([]);
    const battle = check(t);
    expect(compareBattle(strike(battle, true, 0)).attack).toBe(27);
    const ended = move(battle, { kind: "end" });
    for (const slot of [0, 2, 3])
      expect(ended.players[0].field[slot]?.bonus).toBe(0);
  });

  it("can stop after one target", () => {
    const t = skip(pick(pay(routePosition(5)), 2));
    expect(t.steps).toEqual([]);
    expect(t.players[0].field[2]?.bonus).toBe(5);
    expect(t.players[0].field[0]?.bonus).toBe(0);
  });

  it("settles the paid ability without a prompt if no Allies remain", () => {
    const s = routePosition(5),
      p = s.players[0];
    for (const slot of [0, 2, 3]) {
      p.drop.push(p.field[slot]!);
      p.field[slot] = null;
    }
    const t = pay(s);
    expect(t.steps).toEqual([]);
    expect(t.players[0].drop.at(-1)).toEqual(p.hand[0]);
    expect(actor(t)).toBe(1);
  });
});
