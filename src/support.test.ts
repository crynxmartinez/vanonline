import { expect, it } from "vitest";
import { cards, skillsFor } from "./cards";
import { supportRows, priorRows } from "./approved-data";
import { newMatch } from "./session";
import { apply, legal, ready, start, type State } from "./game";
import { project } from "../server/projection";
import { previewAttack } from "./approved-middle";
import { approvedHook, beginSupportAction, endSupportAction } from "./approved";
import { event, retire } from "./bt01";
import {
  approvedContinuous,
  duringBoost,
  duringAttack,
} from "./approved-passive-power";

it("applies the 205 support revisions only to new games and preserves reprint skills", () => {
  const changed = Object.values(cards).filter(
    (c) =>
      [1, 2].includes(c.grade) &&
      supportRows[c.key].text !== priorRows[c.key].text,
  );
  expect(changed).toHaveLength(205);
  for (const card of changed) {
    expect(
      card.preChainSkills.map((a) => a.text),
      card.name,
    ).toEqual(
      supportRows[card.key].text
        .split(/\n(?=\[)/)
        .map((line) => line.replace(/^.*?:\s*/, "")),
    );
    expect(
      skillsFor(card, true, true, true, false).map((a) => a.text),
      card.name,
    ).not.toEqual(card.preChainSkills.map((a) => a.text));
  }
  expect(cards[2036].skills.map((a) => a.text)).toEqual(
    cards[7010].skills.map((a) => a.text),
  );
  const setup = {
    team: "Kagero" as const,
    id: "support",
    roundTwo: true,
    approvedSet: true,
    personaSet: true,
    seed: 99,
  };
  expect(newMatch(setup).state.players[0].supportSet).toBeFalsy();
  expect(
    newMatch({ ...setup, supportSet: true }).state.players.every(
      (p) => p.supportSet,
    ),
  ).toBe(true);
});

let sequence = 0;
const card = (key: number) => ({ id: "s" + ++sequence, key });
const unit = (key: number) => ready(card(key));
function battle() {
  const s = start("Kagero", 123, 0);
  s.phase = "guard";
  s.turn = 6;
  s.active = 0;
  s.attack = {
    from: 0,
    to: 1,
    boost: false,
    drive: 0,
    damage: 0,
    guards: [],
    shield: 0,
    blocked: false,
  };
  for (const p of s.players) {
    p.supportSet = p.personaSet = p.approvedSet = p.roundTwo = true;
    p.field = [unit(21), unit(1), null, null, null, null];
    p.soul = [];
    p.hand = [];
    p.damage = [];
    p.drop = [];
  }
  return s;
}
const pick = (s: State, value = 0) => apply(s, { kind: "pick", value });
const pass = (s: State) => apply(s, { kind: "pass" });
const intercept = (s: State, slot = 0) => apply(s, { kind: "intercept", slot });
it("counts the four remaining Allies for Gallatin and two distinct grade zero Allies for Simurgh", () => {
  const s = battle(),
    p = s.players[1];
  p.field = [unit(21), unit(1), unit(44), unit(46), unit(3), unit(5044)];
  expect(intercept(s).attack!.shield).toBe(10);
  expect(intercept(s, 5).attack!.shield).toBe(10);
  p.field[4] = null;
  expect(intercept(s).attack!.shield).toBe(5);
  expect(legal(s)).not.toContainEqual({ kind: "intercept", slot: 5 });
});
it("applies Skeleton’s extra shield only on the committed mill", () => {
  const s = battle(),
    p = s.players[1];
  p.field[0] = unit(2049);
  p.deck.push(card(21), card(2050));
  const draft = intercept(s);
  expect(draft.attack!.shield).toBe(10);
  const locked = pass(draft);
  expect(locked.steps[0]).toMatchObject({ key: 2049 });
  expect(pick(locked, 1).battles!.at(-1)!.shield).toBe(15);
});
function guard(s: State, key: number) {
  const c = card(key);
  s.players[1].hand.push(c);
  return apply(s, { kind: "guard", id: c.id });
}
const damage = () => ({ ...card(21), up: true });
it("pays Griffin's alternate cost at five damage with no remaining discard", () => {
  const s = battle(),
    p = s.players[1];
  p.damage = Array.from({ length: 5 }, damage);
  p.soul = [card(21), card(22)];
  const paid = pick(pass(guard(s, 6013)));
  expect(legal(paid)).toEqual([{ kind: "pick", value: 1 }, { kind: "skip" }]);
  const done = pick(pick(pick(paid, 1)));
  expect(done.battles!.at(-1)!.shield).toBe(cards[6013].guard + 15);
  expect(done.players[1].soul).toHaveLength(0);
  expect(done.players[1].damage[0].up).toBe(false);
});
it("allows Mandala's payment to grant a single back-row Intercept by name", () => {
  const s = battle(),
    p = s.players[1];
  s.phase = "battle";
  delete s.attack;
  p.damage = [damage()];
  p.field = [unit(5001), unit(5001), null, unit(5057), unit(5057), null];
  const attack = apply(s, { kind: "strike", from: 0, to: 1, boost: false });
  const choice = pick(pick(pick(attack), 1));
  expect(legal(choice)).toEqual(
    [3, 4].map((value) => ({ kind: "pick", value })),
  );
  const done = pick(choice, 4);
  expect(legal(done)).not.toContainEqual({ kind: "intercept", slot: 3 });
  expect(intercept(done, 4).attack!.shield).toBe(cards[5057].guard + 5);
  done.players[1].field[2] = done.players[1].field[4];
  done.players[1].field[4] = null;
  expect(legal(done)).not.toContainEqual({ kind: "intercept", slot: 2 });
});
it("offers Bicorn's hand exception and projects only the chosen boost", () => {
  const s = battle(),
    p = s.players[0];
  s.phase = "battle";
  delete s.attack;
  p.field[0] = unit(3044);
  p.field[0].approvedData = { origin: "hand" };
  p.field[3] = unit(3052);
  const choice = apply(s, { kind: "strike", from: 0, to: 1, boost: true });
  expect(choice.steps[0]).toMatchObject({ key: 3052, optional: true });
  expect(duringBoost(apply(choice, { kind: "skip" }), 0, 10)).toBe(0);
  expect(duringBoost(project(pick(choice), 1).state, 0, 10)).toBe(5);
});
it("checks the card returned by Izumi and keeps all other Allies in play", () => {
  const s = battle(),
    p = s.players[1];
  p.field = [unit(7020), unit(1), unit(21), unit(7011), unit(21), null];
  p.field[3]!.rest = true;
  const done = pick(pass(intercept(s)), 3);
  expect(done.battles!.at(-1)!.shield).toBe(cards[7020].guard + 10);
  expect(done.players[1].hand[0].key).toBe(7011);
});
it.each([2060, 2065, 2071, 4044])(
  "offers Soul instead of Drop for intercept %i",
  (key) => {
    const s = battle(),
      p = s.players[1];
    p.field[0] = unit(key);
    p.damage = Array.from({ length: 5 }, damage);
    let n = pass(intercept(s));
    if (key === 2065) n = pick(n);
    const done = pick(n).players[1];
    expect(done.soul.at(-1)?.key).toBe(key);
    expect(done.drop).toHaveLength(0);
    expect(apply(n, { kind: "skip" }).players[1].drop[0].key).toBe(key);
  },
);
it("checks exactly six on entering Soul and permits a bottom-deck choice", () => {
  const s = battle(),
    p = s.players[1];
  p.field[0] = unit(2041);
  p.soul = Array.from({ length: 5 }, () => card(21));
  const after = pick(pass(intercept(s)), 1).players[1];
  expect(after.soul).toHaveLength(6);
  expect(after.deck[0]).toEqual(p.deck.at(-1));
});
it("allows only a successful Rest to move 4035 to Soul", () => {
  const s = battle();
  s.players[0].field[3] = unit(21);
  const after = pick(pass(guard(s, 4035)), 3);
  expect(pick(after).players[1].soul[0].key).toBe(4035);
  s.players[0].field[3].rest = true;
  expect(pick(pass(guard(s, 4035)), 3).steps).toHaveLength(0);
});
it("reveals Bear's two-card selection to the choosing player only", () => {
  const s = battle();
  s.players[1].deck.push(card(3014), card(21));
  const choice = pick(pass(guard(s, 5080)), 1);
  expect(JSON.stringify(project(choice, 0))).not.toContain(cards[3014].name);
  expect(JSON.stringify(project(choice, 1))).toContain(cards[3014].name);
  const done = pick(choice, 1).players[1];
  expect(done.soul[0].key).toBe(3014);
  expect(done.deck.at(-1)?.key).toBe(21);
  expect(done.field[1]?.bonus).toBe(0);
});
it("uses Essence one then looks at the new top card", () => {
  const s = battle();
  s.players[1].deck.push(card(21), card(22));
  const done = pick(pick(pass(guard(s, 5078)), 1), 1).players[1];
  expect(done.soul[0].key).toBe(22);
  expect(done.deck[0].key).toBe(21);
});
it("uses public thresholds for power on both clients", () => {
  const s = battle(),
    p = s.players[0];
  p.field = [unit(3066), unit(1), unit(77), unit(42), unit(5042), unit(44)];
  p.drop = Array.from({ length: 9 }, () => card(21));
  p.soul = Array.from({ length: 6 }, () => card(21));
  expect(approvedContinuous(s, 0, 2)).toBe(0);
  expect(duringBoost(s, 1, 10)).toBe(5);
  p.supportTurn = { dropCalls: 1, powerColumns: 5 };
  expect(duringAttack(s, 0, false)).toBe(5);
  expect(duringBoost(s, 1, 10)).toBe(8);
  expect(approvedContinuous(s, 0, 2)).toBe(5);
  for (const seat of [0, 1] as const) {
    const { state: view } = project(s, seat);
    expect(duringBoost(view, 1, 10)).toBe(8);
    expect(approvedContinuous(view, seat, 2)).toBe(5);
  }
});
it("projects the Persona retirement bonus without private effect context", () => {
  const s = battle(),
    p = s.players[0];
  p.field[0] = unit(4062);
  const base = previewAttack(s, 0, 1, false);
  p.approvedData = { personaTargetRetired: true, hidden: "must-stay-private" };
  for (const seat of [0, 1] as const) {
    const { state } = project(s, seat);
    expect(previewAttack(state, 0, 1, false)).toBe(base + 3);
    expect(state.players[seat].approvedData).toEqual({
      personaTargetRetired: true,
    });
  }
});
it("does not credit an automatic Workerpod reaction or circle replacement to the Persona", () => {
  const s = battle(),
    p = s.players[0];
  p.field = [unit(42), unit(4027), unit(4034), unit(3082), null, null];
  p.field[0]!.rest = p.field[3]!.rest = true;
  const step = { ...event(0, 4027, "stand"), source: p.field[1]! };
  s.steps.push(step);
  const before = structuredClone(s),
    move = { kind: "pick", value: 0 } as const;
  beginSupportAction(s, p, move);
  p.field[0]!.rest = false;
  approvedHook(s, "stand", 0, 0, p.field[0]!);
  expect(p.field[3]!.rest).toBe(false);
  retire(s, p, 3, true);
  expect(p.approvedData?.personaTargetRetired).toBeFalsy();
  endSupportAction(s, before, 0, move);
  expect(p.supportTurn?.personaStood).toEqual([p.field[0]!.id]);
  expect(p.field[2]!.bonus).toBe(0);
});
it("preserves Persona attribution when a defender declines Gancelot's rescue", () => {
  let s = battle();
  s.phase = "main";
  delete s.attack;
  const [p, q] = s.players;
  p.field[1] = unit(13);
  p.field[0] = unit(2016);
  p.soul = [card(21), card(21)];
  p.damage = [damage(), damage()];
  p.supportTurn = { personaRetires: 1 };
  q.field[0] = unit(2);
  q.field[1] = unit(10);
  q.hand = [card(21)];
  const move = legal(s).find(
    (m) => m.kind === "skill" && m.effect === "vortex",
  )!;
  s = pick(pick(pick(apply(s, move))));
  expect(s.steps[0]).toMatchObject({ review: "rescue" });
  expect(pick(s).players[0].supportTurn?.personaRetires).toBe(1);
  const done = apply(s, { kind: "skip" }).players[0];
  expect(done.approvedData?.personaTargetRetired).toBe(true);
  expect(done.supportTurn?.personaRetires).toBe(2);
  expect(done.field[0]!.bonus).toBe(6);
});
