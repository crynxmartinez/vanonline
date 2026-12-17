import { describe, expect, it } from "vitest";
import { apply, start } from "./game";
import { searchCopies } from "./abilities";
import { CardPicker, groups } from "./picker";
import {
  keys,
  cover,
  showcase,
  propose,
  review,
  History,
  totals,
  removal,
  updateLists,
} from "./deck-tools";
import {
  baseFilters,
  findCards,
  builtins,
  editCard,
  problem,
} from "./workshop";
import {
  beginRun,
  finish,
  fresh,
  reconstruct,
  saveData,
  loadData,
} from "./records";
import { face, portrait, sample } from "./visuals";
import gancelotArt from "./art/card-10.webp?url";
import gancelotThumb from "./thumbs/card-10.webp?url";

function search() {
  const s = start("Royal Paladin", 8, 0);
  s.phase = "main";
  s.steps = [{ kind: "find", search: "recruit" }];
  return s;
}
describe("Visual choices", () => {
  it("uses original art for deck details and thumbnails for grid cards", () => {
    const detail = face(10, "deckDetail");
    expect(detail).toContain(`src="${gancelotArt}"`);
    expect(detail).toContain("Solitary Knight,</span> Gancelot");
    expect(portrait(sample(10), 0, "", "deck")).toContain(`src="${gancelotThumb}"`);
  });
  it("keeps the title inside deck frames and finds a card by title or name", () => {
    const body = portrait(sample(1), 2, "", "deck");
    expect(body).toMatch(
      /class="frameTitle"[^>]*>King of Knights,<\/span> Alfred/,
    );
    expect(portrait(sample(4), 0, "", "deck")).not.toContain("frameTitle");
    expect(portrait(sample(1))).not.toContain("frameTitle");
    const find = (search: string) => findCards({ ...baseFilters, search });
    for (const query of [
      "king OF knights",
      "Alfred",
      "Knights Alfred",
      "BT01/001",
    ])
      expect(find(query)).toEqual([1]);
    expect(find("Aleph")).toEqual([5, 14, 48]);
    expect(find("Embodiment of Victory")).toEqual([5, 14, 48]);
    const picker = new CardPicker(search());
    picker.search = "Little Sage";
    expect(picker.html()).toContain("Marron");
    expect(picker.html()).not.toContain("Blaster Blade");
  });
  it("keeps every legal copy and selects the stable default independently of deck order", () => {
    const s = search(),
      p = s.players[0];
    const picker = new CardPicker(s);
    expect(picker.rows.length).toBeGreaterThan(5);
    picker.selected = picker.rows.find((row) => row.card.key === 2)!;
    const ids = searchCopies(p, 2);
    expect(picker.selected.moves.map((m) => m.copy ?? ids[0])).toEqual(ids);
    p.deck.reverse();
    expect(groups(s)).toEqual(picker.rows);
    const move = picker.resolve(s)!;
    const next = apply(s, move);
    expect(next.steps[0]).toEqual({ kind: "call", key: 2, copy: ids[0] });
    expect(next.seed).toBe(s.seed);
    expect(picker.resolve(next)).toBeUndefined();
    expect(
      apply(next, { kind: "pick", value: 0 }).players[0].field[0]?.id,
    ).toBe(ids[0]);
  });
  it("preserves selected summary under filtering, escapes queries and never mutates on inspection", () => {
    const s = search(),
      copy = structuredClone(s),
      picker = new CardPicker(s);
    picker.selected = picker.rows[0];
    picker.search = "<fake>";
    const html = picker.html();
    expect(html).toContain("No matches");
    expect(html).not.toContain("<fake>");
    expect(html).toContain("✓ ");
    expect(html).toContain("Take none");
    expect(s).toEqual(copy);
    expect(groups({ ...s, active: 1 })).toEqual([]);
    const body = portrait(sample(2), 3);
    expect(body).toContain("artLayer");
    expect(body).toContain("×3");
    expect(body).toContain("frameName");
  });
  it.each([
    [1, "Alfred"],
    [2, "Blaster Blade"],
    [4, "Dragonic Overlord"],
    [5, "Aleph"],
    [13, "Vortex Dragon"],
    [14, "Aleph"],
    [45, "Govannon"],
    [77, "Romario"],
  ] as const)("uses the frame name for card %i", (key, label) => {
    const body = portrait(sample(key));
    expect(body.match(/class="frameName"[^>]*>([^<]*)</)?.[1]).toBe(label);
    expect(body).not.toContain("artName");
    if (key === 1)
      expect(body).toContain('aria-label="King of Knights, Alfred,');
  });
  it("offers a legal pass with zero eligible results and shuffles only when resolved", () => {
    const s = search();
    s.steps = [{ kind: "find", search: "search" }];
    const picker = new CardPicker(s);
    expect(picker.rows).toHaveLength(0);
    expect(picker.html()).toContain("No eligible cards");
    expect(picker.html()).toContain("Take none");
    expect(apply(s, { kind: "skip" }).seed).not.toBe(s.seed);
  });
  it.each(["soul", "legion"] as const)(
    "keeps repeated %s payments distinct",
    (kind) => {
      const s = search(),
        p = s.players[0];
      const zone = kind === "soul" ? "soul" : "drop";
      const all = p.deck.filter((c) => c.key === 2);
      p[zone] = all.slice(0, 2);
      p.deck = p.deck.filter((c) => !p[zone].includes(c));
      s.steps =
        kind === "soul"
          ? [{ kind, effect: "vortex", remaining: 2 }]
          : [{ kind, remaining: 2 }];
      const picker = new CardPicker(s);
      expect(picker.rows).toHaveLength(2);
      expect(picker.html()).not.toContain("Take none");
      picker.selected = picker.rows[1];
      const after = apply(s, picker.resolve(s)!);
      expect(after.steps[0]).toMatchObject({ kind, remaining: 1 });
      expect(after.players[0][zone]).toEqual([all[0]]);
      expect(new CardPicker(after).selected).toBeUndefined();
    },
  );
});
describe("Deck workshop", () => {
  it("shows the equipped Ride 2, 3 and 1 regardless of the deck cover", () => {
    for (const d of builtins)
      expect(showcase({ ...d, cover: d.ride[0] })).toEqual([d.ride[2], d.ride[3], d.ride[1]]);
    expect(showcase({ ...builtins[0], ride: [3, 42, 17, 1] })).toEqual([17, 1, 42]);
  });
  it("supports mixed clans and rejects the wrong nation, wrong grade and combined name excess", () => {
    const deck = structuredClone(builtins[0]);
    const mix = propose(deck, "Main", 26, 21).next!;
    expect(problem(mix)).toBe("");
    expect(propose(mix, "Ride2", 17).next).toBeDefined();
    expect(propose(mix, "Ride2", 34).reason).toBeTruthy();
    expect(propose(mix, "Ride0", 1).reason).toBeTruthy();
    expect(propose(mix, "Main", 1, 9).reason).toMatch(/copies/);
    expect(propose(mix, "Main", 10).reason).toMatch(/full/);
  });
  it("treats a full-list swap as a single reversible edit", () => {
    const a = structuredClone(builtins[0]),
      history = new History();
    const b = propose(a, "Main", 10, 9).next!;
    expect(totals(b).main).toBe(50);
    history.push(a);
    expect(history.move(b)).toBe(a);
    expect(history.move(a, true)).toBe(b);
    history.move(b);
    history.push(a);
    expect(history.future).toEqual([]);
    expect(keys(a)).toContain(2);
    a.cover = 2;
    expect(cover(a)).toBe(2);
    a.cover = 5;
    expect(cover(a)).toBe(1);
  });
  it("reports independent repair paths and supports fixing an existing overfull list", () => {
    const deck = structuredClone(builtins[0]);
    deck.ride[3] = 0;
    editCard(deck, "Main", 12, 1);
    const issues = review(deck);
    expect(issues.some((x) => x.slot === "Ride3")).toBe(true);
    expect(issues.some((x) => x.filter === "Trigger")).toBe(true);
    expect(issues.some((x) => x.id === "main")).toBe(true);
    expect(propose(deck, "Main", 10, 12).next).toBeDefined();
  });
  it("protects starters, requires a valid replacement and restores only affected references", () => {
    const data = fresh(),
      d = { ...structuredClone(builtins[0]), id: "custom" };
    data.decks.push(d);
    data.equipped = d.id;
    const run = beginRun(d, builtins[1], 0, 10);
    data.active = run;
    data.history.push(structuredClone(run));
    expect(() => removal(data, "starter0", "starter0")).toThrow();
    expect(() => removal(data, d.id, "starter0", d.id)).toThrow();
    const change = removal(data, d.id, "starter0", "starter1");
    expect(change.fight).toBe("starter0");
    expect(updateLists(data, change.changes, () => false)).toBe(false);
    expect(data.equipped).toBe("custom");
    expect(data.decks[0]).toBe(d);
    updateLists(data, change.changes, () => true);
    expect(data.decks).toEqual([]);
    expect(data.equipped).toBe("starter1");
    expect(data.active).toBe(run);
    expect(data.history[0]).toEqual(run);
    const undo = change.restore(data, change.fight);
    expect(undo.changes.equipped).toBe("custom");
    expect(undo.fight).toBe("starter0");
    expect(undo.changes.decks[0]).toEqual(d);
  });
  it("persists independent drafts, prevents stale writes and preserves originals", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
    };
    const data = loadData(storage);
    data.decks = [{ ...structuredClone(builtins[0]), id: "copy" }];
    saveData(data, storage);
    const stale = loadData(storage);
    const draft = structuredClone(data.decks[0]);
    editCard(draft, "Main", 2, -1);
    updateLists(data, { draft }, () => {
      saveData(data, storage);
      return true;
    });
    expect(() =>
      updateLists(stale, { decks: [] }, () => {
        saveData(stale, storage);
        return true;
      }),
    ).toThrow(/newer/);
    expect(stale.decks).toHaveLength(1);
    const reloaded = loadData(storage);
    expect(totals(reloaded.draft!).main).toBe(49);
    expect(totals(reloaded.decks[0]).main).toBe(50);
  });
  it("keeps test games independent of suspended games, saves and history", () => {
    const data = fresh(),
      custom = structuredClone(builtins[0]);
    const active = beginRun(custom, builtins[1], 0, 25);
    data.active = active;
    const trial = beginRun(custom, builtins[1], 1, 8);
    trial.test = true;
    editCard(custom, "Main", 1, -1);
    finish(data, trial, reconstruct(trial));
    expect(trial.result).toBeDefined();
    expect(data.active).toBe(active);
    expect(data.history).toEqual([]);
    expect(totals(trial.setup.lists[0]).main).toBe(50);
  });
});
