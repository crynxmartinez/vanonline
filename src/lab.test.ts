import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyze,
  analysisView,
  relatedCards,
  filterAdvanced,
  toggleFavorite,
} from "./lab";
import { HandLab, trialBatch } from "./lab-hand";
import {
  compareDecks,
  exportList,
  importList,
  listCode,
  revisions,
  snapshot,
} from "./lab-lists";
import { cards } from "./cards";
import { apply, opening } from "./game";
import {
  builtins,
  editCard,
  findCards,
  pickerFilters,
  problem,
} from "./workshop";
import { totals } from "./deck-tools";
import { fresh, loadData, saveData } from "./records";
function storage() {
  const map = new Map<string, string>();
  const local = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
  };
  vi.stubGlobal("localStorage", local);
  return local;
}
afterEach(() => vi.unstubAllGlobals());
describe("Deck analysis and filters", () => {
  it("counts printed abilities and separate zones consistently with the deck editor", () => {
    const d = builtins[0],
      t = totals(d),
      {
        zones: [main, ride, g],
        errors,
      } = analyze(d);
    expect(main).toMatchObject({
      Cards: 50,
      Triggers: 16,
      Sentinels: 4,
      Shield: t.shield,
      Boosters: 30,
      "Draw triggers": 4,
      Retire: 6,
      Essence: 3,
    });
    expect(main.Draw).toBeGreaterThan(main["Draw triggers"]);
    expect(ride).toMatchObject({ Cards: 4, Boosters: 2, Retire: 1, Search: 2 });
    expect(g).toEqual({});
    expect(errors).toEqual([]);
    expect(analysisView(d)).toContain("Legality errors · 0");
    expect(analyze(builtins[1]).zones[0]["Counter Flip"]).toBe(10);
  });
  it("distinguishes optional named-piece warnings from legality", () => {
    const deck = structuredClone(builtins[0]);
    deck.ride[3] = 5002;
    const report = analyze(deck);
    expect(report.errors).toEqual([]);
    expect(
      report.warnings.some((message) => message.includes("Blaster Dark")),
    ).toBe(true);
    editCard(deck, "Main", 4024, 1);
    expect(
      analyze(deck).warnings.some((message) =>
        message.includes("Majesty Lord Blaster needs Blaster Dark"),
      ),
    ).toBe(false);
    expect(analyze(deck).errors.length).toBeGreaterThan(0);
    for (const key of [5002, 2, 4024, 5016, 5003]) {
      const html = relatedCards(key, true);
      expect(html).toContain("Alternatives");
      expect(html).toContain("inspect:");
      expect(html).not.toContain("undefined");
    }
    expect(report.zones[0].Critical).toBe(4);
    expect(relatedCards(5002)).toContain("Required pieces");
    expect(relatedCards(5003)).toContain("Flip 2");
    expect(relatedCards(5005)).toContain("Dragonic Overlord");
  });
  it("applies OR within filters and AND across groups, preserving slot and nation", () => {
    const pool = findCards(pickerFilters(builtins[0], "Ride2"));
    expect(
      filterAdvanced(pool, [
        "Power:8,000",
        "Power:9,000",
        "Shield:5,000",
        "Timing:AUTO",
        "Effect:Retire",
        "Zone:Persona",
      ]),
    ).toEqual(expect.arrayContaining([2, 4024]));
    expect(filterAdvanced(pool, ["Timing:AUTO"])).not.toContain(4);
    expect(filterAdvanced(pool, [])).toEqual(pool);
    expect(filterAdvanced([1, 2, 11], ["Trait:Sentinel"])).toEqual([11]);
    expect(
      filterAdvanced([2, 5002, 5003], ["Keyword:Blaster", "Effect:Search"]),
    ).toEqual([5002, 5003]);
    storage();
    toggleFavorite(11);
    expect(filterAdvanced([1, 2, 11], ["Saved:Favorites"])).toEqual([11]);
    toggleFavorite(11);
    expect(filterAdvanced([11], ["Saved:Favorites"])).toEqual([]);
  });
});
describe("Test Hand", () => {
  it.each(builtins)(
    "matches a live opening and supports three discard turns · $name",
    (deck) => {
      const copy = structuredClone(deck);
      const lab = new HandLab(deck, 143);
      const start = opening(deck.team, 143, [deck, builtins[0]]);
      start.redrawSeat = 0;
      const initial = apply(start, { kind: "first", seat: 0 });
      expect(lab.state.players[0].hand).toEqual(initial.players[0].hand);
      lab.toggle(1);
      lab.toggle(3);
      const after = apply(
        apply(initial, { kind: "redraw", ids: lab.selected }),
        { kind: "redraw", ids: [] },
      );
      lab.commit();
      expect(lab.state.players[0].hand).toEqual(after.players[0].hand);
      expect(lab.state.players[0].hand.length).toBe(6);
      for (let grade = 1; grade <= 3; grade++) {
        lab.toggle(1);
        lab.toggle(0);
        const id = lab.selected[0];
        lab.commit();
        const p = lab.state.players[0];
        expect(p.drop.some((c) => c.id === id)).toBe(true);
        expect(cards[p.field[1]!.key].grade).toBe(grade);
        expect(lab.html()).not.toContain("undefined");
      }
      expect(deck).toEqual(copy);
      expect(new HandLab(deck, 143).state.players[0]).toEqual(
        initial.players[0],
      );
    },
  );
  it("handles an optional ride search before discard practice", () => {
    const deck = structuredClone(builtins[0]);
    deck.ride = [3039, 3073, 3007, 3006];
    const lab = new HandLab(deck, 19);
    lab.commit();
    for (let i = 0; i < 3; i++) {
      lab.toggle(0);
      lab.commit();
    }
    expect(lab.state.players[0].field[1]?.key).toBe(3006);
  });
  it("repeats seeds for 100 and 1,000 trials using the actual list", () => {
    const deck = builtins[0];
    const lab = new HandLab(deck, 761);
    lab.toggle(0);
    lab.test(100, 435);
    expect(lab.results).toEqual(trialBatch(deck, 435, 100));
    expect(lab.selected).toEqual([lab.state.players[0].hand[0].id]);
    expect(lab.html()).toContain("Simulated · 100 hands · seeds 435–534");
    const thousand = trialBatch(deck, 103, 1000);
    expect(thousand.n).toBe(1000);
    expect(thousand.counts.sentinel).toBeGreaterThan(0);
    expect(thousand.counts.pair).toBe(0);
    expect(thousand.totalRedrawn).toBeGreaterThan(0);
  });
});
describe("List exchange and local revisions", () => {
  const deck = {
    ...builtins[0],
    id: "custom",
    name: "β 🎴 <stem>",
    folder: "List",
    notes: "private",
    favorite: true,
  };
  it("exports only list data, assigns fresh IDs and escapes comparisons", () => {
    for (const data of [listCode(deck), exportList(deck)]) {
      const result = importList(data, "new");
      expect(result).toMatchObject({
        name: deck.name,
        id: "new",
        units: deck.units,
      });
      expect(result.notes).toBeUndefined();
      expect(result.folder).toBeUndefined();
      expect(problem(result)).toBe("");
      expect(compareDecks(undefined, result)).not.toContain("<stem>");
    }
    const changed = structuredClone(deck);
    editCard(changed, "Main", 1, -1);
    expect(compareDecks(deck, changed)).toContain("3 → 2");
  });
  it("rejects malformed, illegal, duplicate and incompatible imports", () => {
    const original = JSON.parse(exportList(deck));
    const bad = [
      { format: "v2" },
      { units: [["1", 1]] },
      { units: [[1, Infinity]] },
      {
        units: [
          [1, 1],
          [1, 3],
        ],
      },
      { units: [[4, 1]] },
      { ride: [1, 2, 3, 4] },
      { g: [2] },
      { cover: 4 },
      { nation: "Other" },
      { name: "" },
    ];
    for (const row of bad)
      expect(() =>
        importList(JSON.stringify({ ...original, ...row }), "new"),
      ).toThrow();
    for (const text of ["VO2.xyz", "x".repeat(17000), "VO1.**", "{}", "null"])
      expect(() => importList(text, "new")).toThrow();
  });
  it("keeps notes and drafts through save/reload and isolates historical deck data", () => {
    const local = storage();
    const data = { ...fresh(), decks: [deck], draft: deck };
    saveData(data, local);
    expect(loadData(local).draft).toEqual(deck);
    snapshot(deck);
    const copy = structuredClone(deck);
    editCard(copy, "Main", 1, -1);
    snapshot(copy);
    snapshot(copy);
    expect(revisions(deck.id).map((x) => x.deck)).toEqual([copy, deck]);
    expect(revisions("other")).toEqual([]);
  });
});
