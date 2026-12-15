import { expect, it } from "vitest";
import {
  builtins,
  nation,
  typeOf,
  problem,
  editCard,
  findCards,
  baseFilters,
  pickerFilters,
  nationPoolNote,
  deckNations,
} from "./workshop";
import { beginRun, reconstruct, record, loadData, saveData } from "./records";
import { policy } from "./ai";
import { actor, apply, legal, power, isPersonaRide } from "./game";
import { cards } from "./cards";
import { rules, checkEntry, legacyStats } from "./legacy";
import { newMatch, view } from "./session";

it("includes starter and adapted cards together in the base catalog", () => {
  expect(findCards(baseFilters)).toHaveLength(476);
  expect(findCards({ ...baseFilters, era: "Original" })).toHaveLength(476);
  expect(pickerFilters(builtins[0], "Main")).not.toHaveProperty("status");
  const catalog = findCards(baseFilters);
  expect(catalog.filter((k) => !cards[k].practice)).toHaveLength(30);
  expect(catalog.filter((k) => cards[k].practice)).toHaveLength(446);
  expect(findCards({ ...baseFilters, era: "Local" })).toHaveLength(0);
  expect(findCards({ ...baseFilters, search: "BT01/002" })).toEqual([2]);
  const deck = structuredClone(builtins[0]);
  editCard(deck, "Main", 1, 1);
  expect(problem(deck)).toMatch(/copies/);
  editCard(deck, "Main", 1, -1);
  expect(problem(deck)).toBe("");
  editCard(deck, "Ride1", 1, 1);
  expect(problem(deck)).toMatch(/Ride/);
  expect(builtins.map(problem)).toEqual(["", ""]);
});
it.each(rules.eras)(
  "applies Legacy Prem to %s and preserves shields and other grades",
  (era) => {
    for (const grade of [0, 1, 2, 3, 4]) {
      const stats = legacyStats({ era, grade, power: 13, guard: 15 });
      expect(stats).toEqual({ era, power: grade === 3 ? 11 : 13, guard: 15 });
    }
    const clan = era === "D" ? "Keter Sanctuary" : "Royal Paladin";
    expect(nation(clan)).toBe("Keter Sanctuary");
    const card = { name: "Example", clan, giftIcon: true };
    expect(() => checkEntry("Keter Sanctuary", card, "Main")).not.toThrow();
    expect(() => checkEntry("Dragon Empire", card, "Main")).toThrow(
      /Wrong nation/,
    );
    for (const flag of ["energy", "giftAbility", "over"])
      expect(() =>
        checkEntry("Keter Sanctuary", { ...card, [flag]: true }, "Main"),
      ).toThrow(/Excluded/);
  },
);
it("runs a single deck across releases and keeps a grade 4 Main unit outside the G deck", () => {
  // Temporary examples exercise later releases without publishing unverified cards.
  const deck = structuredClone(builtins[0]);
  const examples = [
    { key: 9001, era: "G", grade: 1, replace: 43 },
    { key: 9002, era: "V", grade: 4, replace: 21 },
    { key: 9003, era: "D", grade: 3, replace: 9 },
  ] as const;
  try {
    for (const { key, era, grade, replace } of examples) {
      cards[key] = {
        ...cards[21],
        key,
        grade,
        name: "Fixture " + era,
        clan: era === "D" ? deck.nation : "Royal Paladin",
        ...legacyStats({ era, grade, power: 13, guard: 15 }),
        drive: grade >= 3 ? 2 : 1,
        personaRide: era === "D",
      };
      deck.units.find(([k]) => k === replace)![0] = key;
    }
    expect(problem(deck)).toBe("");
    expect(typeOf(9002)).toBe("Unit");

    const s = start(deck.team, 6, 0, [deck, builtins[1]]);
    const p = s.players[0];
    expect(p.g).toHaveLength(0);
    const persona = { key: 9003, id: "D1" };
    p.field[1] = ready(persona);
    p.field[0] = ready({ key: 9002, id: "V1" });
    expect(power(s, 0, 1)).toBe(11);
    expect(power(s, 0, 0)).toBe(13);
    expect(isPersonaRide(persona, { ...persona, id: "D2" }, true)).toBe(true);
    expect(isPersonaRide(persona, { ...persona, id: "D2" }, false)).toBe(false);
    Object.assign(cards[9003], { energy: true });
    expect(problem(deck)).toMatch(/Excluded/);
  } finally {
    for (const { key } of examples) delete cards[key];
  }
});
it("keeps the same format for both starters and when resuming old 1.5 saves", () => {
  for (const human of builtins) {
    for (const [j, ai] of builtins.entries()) {
      const run = beginRun(human, ai, j, 12);
      expect(run.setup.format).toBe("Legacy Prem 1.5");
      const m = newMatch(run.setup);
      expect(view(m, 0).format).toBe(rules.version);
      expect(view(m, 1).format).toBe(rules.version);
      expect(m.state.players.map((p) => p.g.length)).toEqual([
        human.g.length,
        ai.g.length,
      ]);
      expect(m.state.players.map((p) => p.hasStandTriggers)).toEqual([
        true,
        true,
      ]);
      expect(m.state).not.toHaveProperty("mixed");
      delete run.setup.format;
      Object.assign(run.setup, { mixed: true });
      expect(reconstruct(run)).toEqual(m.state);
      Object.assign(run.setup, { format: "Standard" });
      expect(() => reconstruct(run)).toThrow(/Legacy Prem/);
    }
  }
});
it("retires custom cards while preserving valid decks and backing up affected saves", () => {
  const storage = new Map<string, string>();
  const store = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
  };
  const d = loadData(store),
    draft = structuredClone(builtins[0]);
  draft.id = "old";
  draft.ride[3] = 101;
  draft.g = [102];
  draft.units.push([109, 1]);
  d.decks = [draft];
  d.equipped = "old";
  d.active = beginRun(draft, builtins[1], 1, 1);
  const good = beginRun(builtins[0], builtins[1], 1, 2);
  d.history = [good, d.active];
  saveData(d, store);
  const raw = store.getItem("vanonline.local.1");
  const next = loadData(store);
  expect(next.decks[0].ride).toEqual([3, 42, 2, 0]);
  expect(next.decks[0].units).toEqual(builtins[0].units);
  expect(next.decks[0].g).toEqual([]);
  expect(next.equipped).toBe(builtins[0].id);
  expect(next.history).toEqual([good]);
  expect(next.active).toBeUndefined();
  saveData(next, store);
  expect(store.getItem("vanonline.local.1.before-retirement")).toBe(raw);
  expect(loadData(store)).toEqual(next);
  expect(() => practice(0, 1)).toThrow();
  expect(() => practice(101, 1)).toThrow();
});
it("preserves the last good save when a write fails", () => {
  let value: string | null = null;
  const store = {
    getItem: () => value,
    setItem: (_: string, v: string) => {
      value = v;
    },
  };
  const data = loadData(store);
  data.profile.name = "Sky";
  saveData(data, store);
  expect(loadData(store).profile.name).toBe("Sky");
  value = "invalid";
  expect(() => loadData(store)).toThrow();
  expect(() =>
    saveData(data, {
      setItem() {
        throw Error("quota");
      },
    }),
  ).toThrow();
});
it("allows every pairing with independent seats and reproducible playback", () => {
  for (const human of builtins)
    for (const [level, opponent] of builtins.entries())
      for (const seed of [100, 101]) {
        const r = beginRun(human, opponent, level, seed);
        let state = newMatch(r.setup).state;
        const ids = state.players.flatMap((p) =>
          [...p.deck, ...p.ride, ...p.g, p.field[1]!].map((c) => c.id),
        );
        expect(new Set(ids).size).toEqual(ids.length);
        for (let i = 0; i < 1500 && state.phase !== "over"; i++) {
          const m =
            state.phase === "opening"
              ? legal(state)[seed % 2]
              : policy(state, actor(state) ? level : 1);
          record(r, state, m);
          state = apply(state, m);
        }
        expect(state.phase).toBe("over");
        expect(reconstruct(r)).toEqual(state);
        expect(reconstruct(r, 0).phase).toBe("opening");
      }
}, 60000);
import { finish, recover } from "./records";
import { position, warning, completed, type Training } from "./lessons";
import { ready, start, practice } from "./game";
it("protects newer history from stale tabs and records each result once", () => {
  let value: string | null = null;
  const store = {
    getItem: () => value,
    setItem: (_: string, v: string) => {
      value = v;
    },
  };
  const first = loadData(store),
    second = loadData(store);
  const r = beginRun(builtins[0], builtins[0], 0, 2);
  first.active = r;
  const s = reconstruct(r);
  finish(first, r, s);
  finish(first, r, s);
  expect(first.history.length).toBe(1);
  expect(first.active).toBeUndefined();
  saveData(first, store);
  expect(() => saveData(second, store)).toThrow(/newer/);
  expect(loadData(store).history.length).toBe(1);
});
it("allows the acting AI to handle a post-hit ability opposite an empty slot", () => {
  const s = start("Royal Paladin", 4);
  s.phase = "battle";
  s.turn = 4;
  const p = s.players[0];
  p.field[0] = ready({ key: 9, id: "front" });
  p.soul = p.deck.splice(0, 8);
  p.damage = p.deck.splice(0, 5).map((c) => ({ ...c, up: true }));
  const hit = apply(
    apply(s, { kind: "strike", from: 0, to: 1, boost: false }),
    { kind: "pass" },
  );
  expect(actor(hit)).toBe(0);
  expect(legal(hit)).toContainEqual(policy(hit, 0));
});
it("restores a paid ride without asking the player to discard twice", () => {
  const r = beginRun(builtins[0], builtins[1], 2, 20);
  let s = reconstruct(r);
  for (const move of [
    { kind: "first", seat: 0 },
    { kind: "redraw", ids: [] },
    { kind: "redraw", ids: [] },
  ] as const) {
    const m = structuredClone(move) as import("./game").Move;
    record(r, s, m);
    s = apply(s, m);
  }
  const m = legal(s).find((m) => m.kind === "ride")!;
  record(r, s, m);
  s = apply(s, m);
  const restored = recover(JSON.parse(JSON.stringify(r))).state;
  expect(restored.players[0].drop).toHaveLength(1);
  expect(restored.steps.length).toBeGreaterThan(0);
  expect(restored).toEqual(s);
});
it("requires a successful guard and a real boost for lessons", () => {
  const t: Training = {
    index: 3,
    seed: 2,
    guided: true,
    card: 0,
    done: false,
    tip: "",
  };
  const defend = position(t);
  expect(warning(t, defend, { kind: "pass" })).toBeTruthy();
  expect(
    completed(
      t,
      { ...defend, phase: "battle", attack: undefined },
      { kind: "collect" },
    ),
  ).toBe(false);
  t.index = 2;
  const boost = position(t);
  expect(
    warning(t, boost, { kind: "strike", from: 1, to: 1, boost: false }),
  ).toBeTruthy();
  expect(legal(boost)).toContainEqual({
    kind: "strike",
    from: 1,
    to: 1,
    boost: true,
  });
});
it("separates AI styles on a legal formation and ignores unseen cards", () => {
  const s = position({
    index: 2,
    seed: 2,
    guided: true,
    card: 0,
    done: false,
    tip: "",
  });
  s.players[0].field[0] = ready({ key: 2, id: "ally" });
  s.players[0].field[3] = ready({ key: 42, id: "rear" });
  s.players[0].field[2] = ready({ key: 21, id: "ally2" });
  const moves = [0, 1, 2].map((level) => policy(s, level));
  expect(new Set(moves.map((m) => JSON.stringify(m))).size).toBeGreaterThan(1);
  s.players[1].hand.reverse();
  s.players[0].deck.reverse();
  s.players[1].deck.reverse();
  expect([0, 1, 2].map((level) => policy(s, level))).toEqual(moves);
});
it("allows all compatible clans in Main and Ride and preserves them in a saved match", () => {
  const [keter, dragon] = structuredClone(builtins);
  expect(findCards(pickerFilters(keter, "Main"))).toHaveLength(119);
  expect(findCards(pickerFilters(dragon, "Main"))).toHaveLength(95);
  expect(findCards(pickerFilters(keter, "Ride2"))).toContain(17);
  expect(findCards(pickerFilters(dragon, "Ride2"))).toContain(34);
  expect(() => editCard(keter, "Main", 34, 1)).toThrow(/Wrong nation/);
  expect(() => editCard(dragon, "Ride2", 17, 1)).toThrow(/Wrong nation/);
  editCard(keter, "Main", 21, -1);
  editCard(keter, "Main", 26, 1);
  editCard(keter, "Ride2", 17, 1);
  editCard(dragon, "Main", 22, -1);
  editCard(dragon, "Main", 35, 1);
  editCard(dragon, "Ride2", 34, 1);
  expect([keter, dragon].map(problem)).toEqual(["", ""]);
  const run = beginRun(keter, dragon, 0, 91);
  const restored = reconstruct(JSON.parse(JSON.stringify(run)));
  const [p, q] = restored.players;
  expect(p.ride.map((c) => c.key)).toContain(17);
  expect(q.ride.map((c) => c.key)).toContain(34);
  expect(p.deck.map((c) => c.key)).toContain(26);
  expect(q.deck.map((c) => c.key)).toContain(35);
  p.field[1] = ready({ key: 1, id: "alfred" });
  p.field[0] = ready({ key: 26, id: "wiseman" });
  p.field[2] = ready({ key: 21, id: "gallatin" });
  restored.active = 0;
  expect(power(restored, 0, 1)).toBe(15);
});
it("exposes nations with cards and flags pools lacking enough triggers", () => {
  expect(deckNations).toEqual(
    expect.arrayContaining([
      "Keter Sanctuary",
      "Dragon Empire",
      "Dark States",
      "Brandt Gate",
      "Stoicheia",
    ]),
  );
  for (const name of [
    "Keter Sanctuary",
    "Dragon Empire",
    "Brandt Gate",
    "Dark States",
    "Stoicheia",
  ])
    expect(nationPoolNote(name)).toBe("");
  expect(nationPoolNote("Lyrical Monasterio")).toBe("");
  expect(nationPoolNote("Unavailable")).toContain("Draft only");
});
