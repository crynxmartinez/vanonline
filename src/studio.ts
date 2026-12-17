import { skillList } from "./skill-ui";
import { cards, teams, packs, rules, number } from "./cards";
import {
  type Deck,
  builtins,
  problem,
  deckNations,
  allCards,
  baseFilters,
  nation,
  nationPoolNote,
  pickerFilters,
  findCards,
  editCard,
  code,
} from "./workshop";
import {
  History,
  keys,
  cover,
  eligible,
  improvesIssue,
  quantity,
  propose,
  review,
  totals,
  removal,
  updateLists,
} from "./deck-tools";
import { portrait, sample, artwork, escapeText as esc, face, unitIdentity } from "./visuals";
import type { Data } from "./records";
import {
  advancedControls,
  analysisView,
  favoriteButton,
  filterAdvanced,
  readAdvanced,
  relatedCards,
  toggleFavorite,
} from "./lab";
import {performanceRows} from "./match-report";
import {versionOf} from "./deck-version";
import { HandLab } from "./lab-hand";
import { mountRecommendations } from "./recommendations-ui";
import {
  compareDecks,
  downloadList,
  importList,
  shareCode,
  revisions,
  snapshot,
} from "./lab-lists";

import {resourcePanel,chainPanel,bossPicker,guide,bossButton,packagePreview} from "./boss-ui";
import {bossKeys} from "./eligibility";
import {chainPreview,startBoss,fillPackage} from "./boss-workshop";
const button = (
  id: string,
  text: string,
  style = "",
  disabled = false,
  label = "",
) =>
  `<button class="key ${style}" data-ui="${esc(id)}" ${disabled ? "disabled" : ""} ${label ? 'aria-label="' + esc(label) + '"' : ""}>${text}</button>`;
const select = (
  name: string,
  label: string,
  options: string[],
  current = "All",
) =>
  `<select aria-label="${label}" data-studio="${name}">${[...new Set(options)].map((option) => `<option value="${esc(option)}" ${current === option ? "selected" : ""}>${esc(option === "All" ? "All " + label.toLowerCase() : option)}</option>`).join("")}</select>`;
const search = (query: string, label: string) =>
  `<input id="studioSearch" type="search" aria-label="${label}" placeholder="${label}" value="${esc(query)}">`;
const id = () => crypto.randomUUID();
const status = (d: Deck, data: Data) =>
  problem(d) ? "Draft" : d.id === data.equipped ? "Equipped" : "Ready";
const sorted = (d: Deck, slot: string) =>
  [...new Set(slot === "G" ? d.g : d.units.map(([k]) => k))].sort(
    (a, b) =>
      (cards[a]?.grade ?? -1) - (cards[b]?.grade ?? -1) ||
      (cards[a]?.name ?? "").localeCompare(cards[b]?.name ?? ""),
  );
const image = (d: Deck) =>
  cover(d)
    ? artwork("card-" + cover(d), face(cover(d)))
    : '<span class="noCover">◆</span>';
const named = (k: number, n = 0, status = "") =>
  cards[k] ? portrait(sample(k), n, status, "deck") : "Unknown card " + k;
type Callbacks = {
  toolOpen?: (value: boolean) => void;
  save: () => boolean;
  test: (d: Deck) => void;
  use: (id: string) => void;
  close: () => void;
  nav: () => string;
};

import {chips} from "./query-ui";
import {withoutClause} from "./card-query";
export class Studio {
  private classReturn?: {key:number;query:string;scroll:number};
  starters = false;
  picker = false;
  fight: string;
  modal = "";
  target = "";
  preview = "";
  notice = "";
  editing?: Deck;
  history = new History();
  dirty = false;
  slot = "Main";
  tab = "cards";
  out?: number;
  cursor = 0;
  filters = { ...baseFilters };
  private advanced: string[] = [];
  private folder = "All";
  private favoritesOnly = false;
  private hand?: HandLab;
  private compare?: Deck;
  private baseline?: Deck;
  private repair?: ReturnType<typeof review>[number];
  private pendingImport?: Deck;
  private importText = "";
  private snapshots: ReturnType<typeof revisions> = [];
  inDeck = false;
  query = "";
  nation = "All";
  state = "All";
  deleted?: ReturnType<typeof removal>;
  private offsets = new Map<string, number>();
  private returnFocus = "";
  private returnPanel = "";
  private leaving = false;
  private savedDraft = false;
  constructor(
    private root: HTMLElement,
    private data: Data,
    private hooks: Callbacks,
  ) {
    this.fight = data.equipped;
  }
  get lists() {
    return [...this.data.decks, ...builtins];
  }
  get current() {
    return this.editing ?? this.lists.find((d) => d.id === this.target);
  }
  open(picker = false, preview = "") {
    this.picker = picker;
    this.preview = this.target = preview;
    this.starters = picker ? builtins.some((d) => d.id === this.fight) : false;
    this.classReturn = undefined;
    this.editing = undefined;
    this.dirty = false;
    this.leaving = false;
    this.notice = "";
    this.clearFilters();
    this.offsets.clear();
    this.modal =
      this.data.draft && !picker && !preview ? "Recover unsaved deck?" : "";
  }
  copyRecommendation(deck: Deck) {
    const next = {
      ...structuredClone(deck),
      id: id(),
      name: deck.name.slice(0, 31) + " copy",
    };
    this.open(false, next.id);
    if (this.put(next)) {
      if (!this.data.draft) this.edit(next);
      else
        this.notice =
          "Copy saved. Recover or discard your earlier draft before editing.";
    } else this.target = this.preview = "";
  }
  private clearFilters() {
    this.folder = "All";
    this.favoritesOnly = false;
    this.nation = this.state = "All";
    this.query = "";
  }
  private get protectedDraft() {
    return (
      this.editing &&
      (this.editing.id === this.data.equipped ||
        (this.picker && this.editing.id === this.fight)) &&
      !!problem(this.editing)
    );
  }
  private header(title: string, caption: string, actions: string) {
    return `<div class="cap">${button("back", "‹", "return", false, "Back")}<h2>${esc(title)}</h2><small>${esc(caption)}</small>${actions}</div>`;
  }
  private poster(d: Deck) {
    const custom = this.data.decks.includes(d),
      state = status(d, this.data);
    return `<article class="deckBox ${state}"><button class="deckCover" data-ui="deck:${d.id}">
 ${image(d)}<b>${d.favorite ? "★ " : ""}${state}</b><span><small>${esc(d.nation)}${d.folder ? " · " + esc(d.folder) : ""}</small><strong>${esc(d.name)}</strong>${totals(d).main} Main · ${d.ride.filter(Boolean).length} Ride · ${d.g.length} G</span></button>
 <div>${button("edit:" + d.id, custom ? (state === "Draft" ? "Fix deck" : "Edit") : "Edit a copy", "flat")}${custom ? button("manage:" + d.id, "Manage") : button("use:" + d.id, this.picker ? "Use" : "Equip")}</div></article>`;
  }
  private list() {
    const data = this.data;
    const source = this.starters ? builtins : data.decks;
    const matches = source
      .filter(
        (d) =>
          (this.nation === "All" || this.nation === d.nation) &&
          (this.state === "All" || this.state === status(d, data)) &&
          (!this.favoritesOnly || d.favorite) &&
          (this.folder === "All" || this.folder === "⌂ " + d.folder) &&
          d.name.toLowerCase().includes(this.query.toLowerCase().trim()),
      )
      .sort(
        (a, b) =>
          Number(b.id === data.equipped) - Number(a.id === data.equipped) ||
          Number(!!b.favorite) - Number(!!a.favorite),
      );
    const empty =
      !this.starters &&
      !data.decks.length &&
      this.nation === "All" &&
      this.state === "All" &&
      !this.query;
    const intro = empty
      ? this.poster(
          this.lists.find((d) => d.id === data.equipped) ?? builtins[0],
        ) +
        `<div class="startList"><h3>Build your first deck</h3><p>Your equipped starter stays available. Edit a copy or choose a nation and build from scratch.</p>${button("starters", "Browse starters")}${button("new", "Start from scratch", "cta")}</div>`
      : "";
    return (
      this.header(
        this.picker ? "Choose deck" : "Decks",
        "Legacy Prem",
        (this.deleted ? button("restore", "Undo delete") : "") +
          button("combos", "Combo decks") +
          button("importList", "Import") +
          button("new", "+ New deck", "cta"),
      ) +
      `<div class="bookTools">${button("mine", "My decks · " + data.decks.length, this.starters ? "" : "current")}${button("starters", "Starters", this.starters ? "current" : "")}${search(this.query, "Find deck")}${!this.starters && data.decks.length ? button("bookFavorites", "★", this.favoritesOnly ? "current" : "", false, "Favorite decks") + select("bookFolder", "Folders", ["All", ...source.filter((x) => x.folder).map((x) => "⌂ " + x.folder)], this.folder) : ""}${select("bookNation", "Nations", ["All", ...deckNations], this.nation)}${select("bookStatus", "Statuses", ["All", "Ready", "Equipped", "Draft"], this.state)}</div>
 <div class="deckList shelf" data-scroll="shelf">${intro || matches.map((d) => this.poster(d)).join("") || "<div>No matching decks. " + button("clearBook", "Clear filters") + "</div>"}</div>` +
      (this.picker ? "" : this.hooks.nav())
    );
  }
  private previewPage(d: Deck) {
    const issues = review(d),
      custom = this.data.decks.includes(d);
    return (
      this.header(
        d.name,
        d.nation,
        button("duplicate", "Duplicate") +
          button("exportList", "Share", "", !!issues.length) +
          (custom ? button("manage:" + d.id, "Manage") : ""),
      ) +
      `<div class="bodyGrid"><div class="deckPreview" data-scroll="preview">${[
        "Ride",
        "Main",
        "G",
      ]
        .map((section) => {
          const rows =
            section === "Ride" ? d.ride.filter(Boolean) : sorted(d, section);
          return `<h3>${section}</h3><div class="album">${rows.map((k) => button("inspect:" + k, named(k, quantity(d, section, k)), "photo", !cards[k])).join("") || "Empty"}</div>`;
        })
        .join("")}</div><div class="summary">
 <h3>${status(d, this.data)}</h3><p>${totals(d).main} Main · ${d.ride.filter(Boolean).length} Ride · ${d.g.length} G</p>
 ${button("use:" + d.id, this.picker ? "Use for this fight" : "Equip", "cta", !!issues.length)}
 ${button("edit:" + d.id, custom ? (issues.length ? "Fix deck" : "Edit") : "Edit a copy")}
 ${issues.map((i) => "<p>" + esc(i.message) + "</p>").join("")}</div></div>`
    );
  }
  private cardControls(
    d: Deck,
    k: number,
    library: boolean,
    issues: ReturnType<typeof review>,
  ) {
    const q = quantity(d, this.slot, k),
      ride = this.slot.startsWith("Ride"),
      name = cards[k]?.name ?? "Unknown card";
    const blocked =
      library || !this.out
        ? propose(d, this.slot, k, library ? this.out : undefined, issues)
            .reason
        : undefined;
    const add = (label: string) =>
      button(
        "plus:" + k,
        label,
        "",
        !!blocked,
        (this.out ? "Swap for " : "Add ") +
          name +
          (blocked ? " · " + blocked : ""),
      );
    const minus = button("minus:" + k, "−", "", !q, "Remove " + name);
    const controls = ride
      ? q
        ? button("clearRide", "Clear")
        : add(d.ride[+this.slot.slice(4)] ? "Replace" : "Use")
      : this.out
        ? library
          ? add("Swap in")
          : k === this.out
            ? button("cancelSwap", "Cancel")
            : ""
        : minus + "<b>" + q + "</b>" + add("+");
    return `<article class="deckTile ${this.out === k && !library ? "outgoing" : ""}" title="${esc(blocked ?? name)}">
 ${button("inspect:" + k, named(k, library ? 0 : q), "photo", !cards[k])}
 <div class="counter">${controls}</div></article>`;
  }
  private editor(d: Deck) {
    const t = totals(d),
      issues = review(d, t),
      ride = this.slot.startsWith("Ride"),
      g = this.slot === "G";
    const repair = this.repair;
    const results = filterAdvanced(
      findCards(this.filters),
      this.advanced,
    ).filter((k) => {
      if (!eligible(d, this.slot, k) || (this.inDeck && !keys(d).includes(k)))
        return false;
      if (!repair) return true;
      const next = propose(d, this.slot, k, this.out, issues).next;
      return !!next && improvesIssue(next, repair);
    });
    const availableG = allCards.some((c) => eligible(d, "G", c.key));
    const activeFilters =
      Object.keys(this.filters).filter(
        (k) =>
          !["nation", "search"].includes(k) &&
          this.filters[k as keyof typeof baseFilters] !==
            pickerFilters(d, this.slot)[k as keyof typeof baseFilters],
      ).length +
      Number(this.inDeck) +
      this.advanced.length;
    const browse = (s: string, label: string) =>
      button(
        "browse:" + s,
        label,
        this.slot === s || (s === "Ride" && ride) ? "current" : "",
      );
    const saveLabel = this.protectedDraft ? "Save draft copy" : "Save";
    const status = this.dirty
      ? this.savedDraft
        ? "Unsaved · recovery on"
        : "Unsaved · recovery off"
      : issues.length
        ? "Saved draft"
        : "Saved";
    return (
      this.header(
        d.name,
        status,
        button("undo", "Undo", "flat", !this.history.past.length) +
          button("redo", "Redo", "flat", !this.history.future.length) +
          button("analysis", "Analyze") +
          button("hand", "Test Hand", "", !!issues.length) +
          button("save", saveLabel, "cta") +
          button("manage", "Manage"),
      ) +
      `<div class="editorNav">${button("switch:cards", "Cards", this.tab === "cards" ? "current" : "")}${button("switch:list", "My list", this.tab === "list" ? "current" : "")}${bossKeys.has(d.ride[3])?button("bossGuide","Boss guide"):""}<span>${esc(d.nation)}</span></div>
 <main class="workArea ${this.tab}">
 <section><div class="workBar">${search(this.filters.search, "Name, race, skill or ID")}${button("filters", "Filters" + (activeFilters ? " · " + activeFilters : ""))}${button("reset", "Reset", "flat")}</div>
 <div class="album" data-scroll="pool">${chips(this.filters.search)}${this.classReturn?button("returnClass","Back to card"):""}${results.map((k) => this.cardControls(d, k, true, issues)).join("") || `<div class="noResults">${g && !availableG ? "No eligible G units in this pool." : "No matches. " + button("reset", "Clear filters")}</div>`}</div></section>
 <section><div class="workBar">${browse("Main", "Main " + t.main + "/50")}${browse("Ride", "Ride " + d.ride.filter(Boolean).length + "/4")}${browse("G", "G " + d.g.length + "/16")}${!ride && !this.out ? button("swapMenu", "Swap", "flat", !sorted(d, this.slot).length) : ""}</div>
 <div class="album ${ride ? "rideSlots" : ""}" data-scroll="list">${
   ride
     ? d.ride
         .map(
           (k, i) =>
             `<article class="deckTile">${button("browse:Ride" + i, `<b>Grade ${i}</b>` + (k ? named(k) : "<span>＋</span>"), "photo rideChoice " + (this.slot === "Ride" + i ? "chosen" : ""))}<div class="counter">${k ? button("inspect:" + k, "Info", "", !cards[k]) + button("clearRide:" + i, "Clear") : ""}</div></article>`,
         )
         .join("")
     : sorted(d, this.slot)
         .map((k) => this.cardControls(d, k, false, issues))
         .join("") ||
       '<div class="noResults">' +
         (g && !availableG
           ? "Optional · no G units available."
           : "Choose a card to add.") +
         "</div>"
 }</div></section></main>
 <div class="workFoot">${
   this.out
     ? "<b>Swap one · " +
       esc(cards[this.out]?.name ?? "Unknown") +
       "</b>" +
       button("cancelSwap", "Cancel")
     : `<div class="draftCurve" aria-live="polite"><b>${esc(d.nation)}　${[0, 1, 2, 3].map((n) => "G" + n + " " + (t.grades.get(n) ?? 0)).join(" · ")}</b>
 <small>Triggers ${t.triggers}/16 · ${[...t.types].map(([type, n]) => type.slice(0, 2) + " " + n).join(" · ") || "None"} · Sentinels ${t.sentinels}/4</small></div>`
 }
 ${button("review", issues.length ? "Review · " + issues.length + " issues" : "✓ Review", issues.length ? "attention" : "flat")}${button("test", "Test vs AI", "", !!issues.length)}${button("equip", "Save & equip", "cta", !!issues.length)}</div>`
    );
  }

  private filtersForm(d: Deck) {
    const pool = allCards.filter((c) => nation(c.clan) === d.nation),
      f = this.filters;
    const field = (key: keyof typeof f, label: string, opts: string[]) =>
      "<label>" +
      label +
      select(key, label, ["All", ...opts], f[key]) +
      "</label>";
    return `<p>${esc(d.nation)} · ${this.slot}</p><div class="filterFields">${field(
      "clan",
      "Clans",
      pool.map((c) => c.clan),
    )}${field("race", "Races", pool.map((c) => c.race).sort())}${this.slot.startsWith("Ride") ? "" : field("grade", "Grades", ["0", "1", "2", "3", "4"])}${this.slot === "G" ? "" : field("type", "Types", ["Trigger", "Order", "Unit"])}${field(
      "trigger",
      "Triggers",
      pool.map((c) => c.trigger ?? "None"),
    )}<label>In this deck<input type="checkbox" id="inDeck" ${this.inDeck ? "checked" : ""}></label></div>${advancedControls(this.advanced)}${button("reset", "Reset")}${button("apply", "Show cards", "cta")}`;
  }
  private popup() {
    const d = this.current!,
      custom = d && this.data.decks.some((x) => x.id === d.id);
    const name = (value: string) =>
      `<input id="name" maxlength="36" aria-label="Deck name" value="${esc(value)}">`;
    const label = (deck: Deck) =>
      `<div class="deckIdentity">${image(deck)}<div>${esc(deck.name)}<small>${esc(deck.nation)}</small></div></div>`;
    const save = button(
      "save",
      this.protectedDraft ? "Save draft copy" : "Save",
      "cta",
    );
    switch (this.modal) {
      case "Complete Ride Chain": return chainPanel(d);
      case "Choose a boss": return bossPicker();
      case "Boss guide": return guide(d);
      case "Proposed list": return packagePreview(d);
      case "Analysis": {
        const why = problem(d);
        return (
          `<div class="draftActions">${button("draftAnalyze", "Combo Analyzer", "cta", !!why)}${button("practiceDraft", "Practice Combo", "", !!why)}${button("test", "Try vs AI", "", !!why)}${button("review", why ? "Fix deck" : "Review changes")}</div>` +
          (why ? "<p>" + esc(why) + "</p>" : "") +
          analysisView(d)
        );
      }
      case "Test Hand":
        return this.hand!.html();
      case "Organize deck":
        return (
          `<div class="labOrganize"><label>Folder<input id="labFolder" maxlength="32" value="${esc(d.folder ?? "")}" placeholder="Unfiled"></label>
          <label>Favorite deck<input id="labFavorite" type="checkbox" ${d.favorite ? "checked" : ""}></label>
          <label>Notes<textarea id="labNotes" maxlength="1500">${esc(d.notes ?? "")}</textarea></label></div>` +
          button(
            "organizeApply",
            this.editing ? "Apply to draft" : "Save details",
            "cta",
          )
        );
      case "Revisions":
        return (
          `<p>Up to 20 snapshots on this device, including previous versions on save.</p><label>Version label <input id="versionLabel" maxlength="48" placeholder="Before changing triggers"></label>` +
          button("snapshot", "Save revision", "cta") +
          this.snapshots
            .map(({ stamp, deck, label }, i) =>
              button(
                "compareRevision:" + i,
                esc(label||deck.name) + " · " + new Date(stamp).toLocaleString(),
              ),
            )
            .join("") +
          "<h3>Compare with a deck</h3>" +
          this.lists
            .filter((x) => x.id !== d.id || this.dirty)
            .map((x) => button("compareDeck:" + x.id, esc(x.name)))
            .join("")
        );
      case "Compare":
        return (
          compareDecks(d, this.compare!) +
          [d,this.compare!].map((row,i)=>'<details><summary>'+(i?"Comparison":"Current")+' · '+esc(row.name)+'</summary>'+resourcePanel(row)+performanceRows(this.data,versionOf(row)).map(t=>'<p>'+esc(t)+'</p>').join("")+'</details>').join("")+
          '<p>Test Hand compares saved versions with identical seeds.</p>'+
          button("branchList","Branch comparison as copy") +
          (this.snapshots.some((x) => x.deck === this.compare) && this.editing
            ? button("restoreRevision", "Load revision in editor", "cta")
            : "") +
          button("revisions", "Revisions")
        );
      case "Export deck":
        return (
          `<p>Share this list code or download JSON. Both omit your notes, folder and favorites.</p><textarea id="labCode" readonly aria-label="List code">${esc(shareCode(d))}</textarea>` +
          button("copyList", "Copy code", "cta") +
          button("downloadList", "Download JSON")
        );
      case "Import deck":
        return (
          `<label>Open JSON<input id="labFile" type="file" accept=".json,application/json"></label><textarea id="labInput" maxlength="16384" aria-label="List code or JSON" placeholder="Paste a VO2 or VO1 list code or deck JSON">${esc(this.importText)}</textarea>` +
          button("previewImport", "Preview import", "cta")
        );
      case "Preview import":
        return (
          "<p>A new draft will open. Save it to keep it in My decks. No deck will be replaced.</p>" +
          compareDecks(undefined, this.pendingImport!) +
          button("acceptImport", "Open new draft", "cta") +
          button("importAgain", "Edit code")
        );
      case "New deck":
        return (
          name("My deck") +
          select("deckNation", "Nation", deckNations, deckNations[0]) +
          '<p id="nationNote">' +
          this.poolNote(deckNations[0]) +
          "</p>" +
          button("create", "Start with Main", "cta") +
          button("create:Ride3", "Choose Grade 3 first") + button("bossPicker","Build Around") +
          "<hr>" +
          button("templates:starter", "Copy a starter") +
          button(
            "templates:custom",
            "Duplicate my deck",
            "",
            !this.data.decks.length,
          )
        );
      case "Copy a starter":
      case "Duplicate my deck":
        return (this.modal === "Copy a starter" ? builtins : this.data.decks)
          .map((x) => button("copy:" + x.id, label(x)))
          .join("");
      case "Recover unsaved deck?":
        return (
          label(this.data.draft!) +
          button("recover", "Resume editing", "cta") +
          button("discardDraft", "Discard unsaved changes", "danger")
        );
      case "Manage deck":
        return (
          label(d) +
          button("rename", "Rename") +
          button("organize", "Notes & folder ★") +
          button("revisions", "Revisions & compare") +
          button("exportList", "Share", "", !!problem(d)) +
          button("cover", "Change cover", "", !keys(d).length) +
          (this.editing
            ? button("saveAs", "Save as copy") +
              save +
              button("equip", "Save & equip", "", !!problem(d))
            : button("duplicate", "Duplicate") +
              button(
                "use:" + d.id,
                this.picker ? "Use for this fight" : "Equip",
                "",
                !!problem(d),
              )) +
          (custom ? button("delete", "Delete deck", "danger") : "")
        );
      case "Swap out":
        return (
          (this.repair
            ? "<p>Choose a non-trigger to replace with a trigger.</p>"
            : "<p>Choose one card to replace.</p>") +
          '<div class="album">' +
          sorted(d, this.slot)
            .filter((k) => !this.repair || !cards[k]?.trigger)
            .map((k) =>
              button("swap:" + k, named(k, quantity(d, this.slot, k)), "photo"),
            )
            .join("") +
          "</div>"
        );
      case "Choose cover":
        return (
          '<div class="album">' +
          keys(d)
            .map((k) => button("cover:" + k, named(k), "photo"))
            .join("") +
          "</div>"
        );
      case "Rename":
      case "Save as copy":
        return (
          name(
            this.modal === "Rename" ? d.name : d.name.slice(0, 31) + " copy",
          ) +
          button(
            "renameSave",
            this.modal === "Rename" ? "Rename" : "Save as copy",
            "cta",
          )
        );
      case "Delete deck?": {
        const stored = this.data.decks.find((x) => x.id === d.id)!;
        return (
          label(stored) +
          (this.editing && this.dirty
            ? "<p>Unsaved edits will also be discarded.</p>"
            : "") +
          (this.data.equipped === d.id
            ? '<label>Equip instead<select id="replacement">' +
              this.lists
                .filter((x) => x.id !== d.id && !problem(x))
                .map(
                  (x) =>
                    `<option value="${esc(x.id)}">${esc(x.name)} · ${esc(x.nation)}</option>`,
                )
                .join("") +
              "</select></label>"
            : "") +
          "<p>Saved matches and replays will be kept.</p>" +
          button("remove:" + d.id, "Delete deck", "danger")
        );
      }
      case "Leave editor?":
        return save + button("leave", "Discard changes", "danger");
      case "Filters":
        return this.filtersForm(d);
      case "Review deck": {
        const t = totals(d),
          issues = review(d, t);
        const illegal = keys(d).filter(
          (k) => nation(cards[k].clan) !== d.nation,
        );
        return `<p>${esc(d.nation)} · ${illegal.length ? illegal.length + " outside nation" : "Nation legal"}</p><p>${esc(nationPoolNote(d.nation))}</p><p>Main · ${
          [...t.grades]
            .sort()
            .map(([g, n]) => "G" + g + " ×" + n)
            .join("  ·  ") || "Empty"
        }<br>Triggers · ${[...t.types].map(([type, n]) => type + " ×" + n).join("  ·  ") || "None"}</p>
 <p>${t.main}/50 Main · ${d.ride.filter(Boolean).length}/4 Ride · ${d.g.length}/16 G<br>${t.triggers}/16 triggers · ${t.heals}/4 Heals · ${t.sentinels}/4 Sentinels</p>
 ${issues.map((issue, i) => button("fix:" + i, esc(issue.message) + " ›", "repair")).join("") || "<h3>Ready to play</h3>"}
 ${this.dirty ? "<h3>Unsaved changes</h3>" + compareDecks(this.baseline, d) : ""}`;
      }
      case "Card details": {
        const c = cards[this.cursor],
          g = this.editing ? this.slot === "G" : !!c.gUnit,
          t = totals(d);
        const used = (g ? t.gNames : t.names).get(c.name) ?? 0;
        const rideCopies = d.ride.filter(
          (k) => cards[k]?.name === c.name,
        ).length;
        const selected = this.editing && quantity(d, this.slot, c.key) > 0;
        const why = this.editing
          ? propose(d, this.slot, c.key, this.out).reason
          : "";
        return `<div class="studioDetail">${face(c.key, "deckDetail")}<div><small>${code(c.key)} · Grade ${c.grade}</small><h3>${esc(c.name)}</h3>${unitIdentity(c,!!this.editing)}
 <p>${number(c.power)} power${c.grade === 3 && !c.guard ? "" : " · " + number(c.guard) + " shield"}${c.trigger ? " · " + c.trigger : ""}</p>
 ${skillList(c.skills)}
 <p>${g ? "G" : "Main + Ride"} · ${used}/4 by name · ${Math.max(0, rules.limit - used)} remaining${!g && rideCopies ? " · " + (used - rideCopies) + " Main + " + rideCopies + " Ride" : ""}</p>${why ? "<small>" + esc(why) + "</small>" : ""}</div></div>
 ${selected && !this.slot.startsWith("Ride") && !this.out ? button("swap", "Swap one", "cta") : ""}
 ${this.editing && !why ? button("plus:" + c.key, this.out ? "Swap in" : this.slot.startsWith("Ride") ? "Use for Grade " + this.slot.slice(4) : "Add to " + this.slot, "cta") : ""}${!this.editing?bossButton(c.key):""}${favoriteButton(c.key)}${relatedCards(c.key, true, d)}`;
      }
      case "Confirm swap": {
        const next = propose(d, this.slot, this.cursor, this.out).next!;
        const a = totals(d),
          b = totals(next);
        const side = (k: number, t: ReturnType<typeof totals>) =>
          `<div>${named(k)}<small>G${cards[k].grade} ×${t.grades.get(cards[k].grade) ?? 0} in Main<br>${t.triggers} triggers · ${t.sentinels} sentinels<br>${number(t.shield)} Main shield</small></div>`;
        return `<div class="swapPair">${side(this.out!, a)}<b>→</b>${side(this.cursor, b)}</div><p>${esc(problem(next) || "Ready to play")}</p>${button("confirmSwap", "Swap one", "cta")}`;
      }
    }
  }
  private poolNote(n: string) {
    const pool = allCards.filter(
      (c) => c.playable && nation(c.clan) === n && !c.gUnit,
    );
    return (
      esc(nationPoolNote(n) || "Mix any clans from this nation.") +
      "<br>" +
      pool.length +
      " cards · " +
      pool.filter((c) => c.trigger).length +
      " trigger cards · " +
      esc([...new Set(pool.map((c) => c.clan))].join(", "))
    );
  }
  remember() {
    this.root.querySelectorAll<HTMLElement>("[data-scroll]").forEach((el) => {
      // A hidden mobile tab reports zero even when it was scrolled.
      if (el.getClientRects().length)
        this.offsets.set(el.dataset.scroll!, el.scrollTop);
    });
  }
  paint() {
    const before = document.activeElement as HTMLElement;
    let focus = before?.dataset.ui;
    const oldModal = this.root.querySelector(".studioDialog");
    let panel =
      before?.closest<HTMLElement>("[data-scroll]")?.dataset.scroll ?? "";
    if (this.modal && !oldModal) {
      this.returnFocus = focus ?? "";
      this.returnPanel = panel;
    }
    if (!this.modal && oldModal) {
      focus = this.returnFocus;
      panel = this.returnPanel;
    }
    const content = this.editing
      ? this.editor(this.editing)
      : this.preview
        ? this.previewPage(this.current!)
        : this.list();
    this.root.className = "menuRoot";
    this.root.innerHTML =
      `<div class="console studio" ${this.modal ? "inert" : ""}>${content}</div>` +
      (this.modal
        ? `<div class="veil"><section role="dialog" aria-modal="true" aria-label="${esc(this.modal)}" class="studioDialog"><h2>${this.modal}</h2>${this.popup()}${button("cancel", this.modal === "Leave editor?" ? "Keep editing" : "Back", "flat")}</section></div>`
        : "") +
      (this.notice
        ? `<div role="status" class="studioToast">${esc(this.notice)}</div>`
        : "");
    this.root
      .querySelectorAll<HTMLElement>("[data-scroll]")
      .forEach(
        (el) => (el.scrollTop = this.offsets.get(el.dataset.scroll!) ?? 0),
      );
    if (this.modal)
      this.root
        .querySelector<HTMLElement>(
          ".studioDialog input:not([type=checkbox]),.studioDialog button:not(.danger):not(:disabled)",
        )
        ?.focus({ preventScroll: true });
    else if (focus)
      this.root
        .querySelector<HTMLElement>(
          (panel ? '[data-scroll="' + panel + '"] ' : "") +
            '[data-ui="' +
            CSS.escape(focus) +
            '"]',
        )
        ?.focus({ preventScroll: true });
  }
  input(el: HTMLInputElement) {
    if (el.id !== "studioSearch") return;
    this.remember();
    const selector = this.editing ? '[data-scroll="pool"]' : ".shelf";
    if (this.editing) this.filters.search = el.value;
    else this.query = el.value;
    // Keep the input mounted so typing does not dismiss the mobile keyboard.
    const template = document.createElement("template");
    template.innerHTML = this.editing ? this.editor(this.editing) : this.list();
    this.root
      .querySelector(selector)!
      .replaceWith(template.content.querySelector(selector)!);
  }
  change(el: HTMLSelectElement) {
    if (el.id === "labFile") {
      const file = (el as unknown as HTMLInputElement).files?.[0];
      const field = this.root.querySelector<HTMLTextAreaElement>("#labInput");
      if (!file || !field) return;
      const fail = () => {
        if (field.isConnected) {
          this.notice = "Choose a readable JSON file up to 16 KB.";
          this.paint();
        }
      };
      if (file.size > 16384) return fail();
      file.text().then((text) => {
        if (field.isConnected) field.value = text;
      }, fail);
      return;
    }
    const key = el.dataset.studio;
    if (key === "deckNation") {
      this.root.querySelector("#nationNote")!.innerHTML = this.poolNote(
        el.value,
      );
      return;
    }
    if (key === "bookNation") this.nation = el.value;
    else if (key === "bookStatus") this.state = el.value;
    else if (key === "bookFolder") this.folder = el.value;
    else return;
    this.offsets.delete("shelf");
    this.paint();
  }

  private resetPool() {
    this.repair = undefined;
    this.advanced = [];
    this.filters = pickerFilters(this.editing!, this.slot);
    this.inDeck = false;
    this.offsets.delete("pool");
  }
  private section(slot: string) {
    this.slot = slot;
    this.out = undefined;
    this.resetPool();
    this.offsets.delete("list");
  }
  private persist(changes: Parameters<typeof updateLists>[1]) {
    if (!updateLists(this.data, changes, this.hooks.save)) {
      this.notice = "Save failed. Your saved list is unchanged.";
      return false;
    }
    return true;
  }
  private checkpoint() {
    if (!this.editing) return;
    this.dirty = true;
    this.savedDraft = this.persist({ draft: this.editing });
  }
  private edit(d: Deck, newDeck = false) {
    this.baseline = this.lists.find((x) => x.id === d.id);
    this.editing = structuredClone(d);
    this.target = d.id;
    this.preview = "";
    this.tab = "cards";
    this.section("Main");
    this.history = new History();
    this.dirty = false;
    this.leaving = false;
    if (newDeck) this.checkpoint();
  }
  private replace(next: Deck) {
    if (next.cover && !keys(next).includes(next.cover)) delete next.cover;
    this.history.push(this.editing!);
    this.editing = next;
    this.checkpoint();
  }
  private put(deck: Deck, equip = false) {
    if (equip && problem(deck)) throw Error(problem(deck));
    const decks = this.data.decks.slice(),
      at = decks.findIndex((x) => x.id === deck.id);
    if (builtins.some((x) => x.id === deck.id))
      throw Error("Edit a copy of a starter.");
    if (at === -1) decks.push(deck);
    else decks[at] = deck;
    const changes: Partial<Data> = { decks };
    if (this.editing) changes.draft = undefined;
    if (equip) changes.equipped = deck.id;
    const previous = this.data.decks[at];
    if (!this.persist(changes)) return false;
    if (previous && JSON.stringify(previous) !== JSON.stringify(deck)) {
      try {
        snapshot(previous);
      } catch {
        this.notice = "Deck saved. The previous revision could not be stored.";
      }
    }
    this.target = deck.id;
    this.deleted = undefined;
    this.starters = false;
    this.clearFilters();
    this.dirty = false;
    if (this.editing) this.editing = this.baseline = deck;
    if (this.preview) this.preview = deck.id;
    return true;
  }
  private saveList(equip = false) {
    const d = this.editing!;
    const next = this.protectedDraft
      ? { ...d, id: id(), name: d.name + " draft" }
      : d;
    if (!this.put(next, equip)) return;
    if (next !== d) this.history = new History();
    if (equip || this.leaving) {
      this.leaving = false;
      this.classReturn = undefined;
    this.editing = undefined;
      this.notice = "";
    }
  }
  private async openDraftTool(analyze: boolean, draft: Deck) {
    const exit = () => {
      this.hooks.toolOpen?.(false);
      this.paint();
      this.root
        .querySelector<HTMLElement>('[data-ui="analysis"]')
        ?.focus({ preventScroll: true });
    };
    this.hooks.toolOpen?.(true);
    const saved = this.data.decks.slice();
    if (this.baseline && !saved.includes(this.baseline))
      saved.unshift({ ...this.baseline, id: draft.id });
    this.root.replaceChildren();
    try {
      if (analyze) {
        mountRecommendations(this.root, {
          draft,
          saved,
          exit,
          tryAI: this.hooks.test,
          copy: (deck) => this.copyRecommendation(deck),
        });
      } else {
        this.root.textContent = "Loading practice…";
        const { mountSandbox } = await import("./sandbox");
        mountSandbox(this.root, exit, -1, [...saved, draft], draft);
      }
    } catch (err) {
      this.notice =
        err instanceof Error ? err.message : "Unable to open draft.";
      exit();
    }
  }
  private onBack() {
    if (this.modal) {
      if (this.modal === "Swap out") this.repair = undefined;
      this.modal = "";
      this.leaving = false;
      return;
    }
    if (this.editing) {
      if (this.out) {
        this.out = undefined;
        this.repair = undefined;
        return;
      }
      if (this.dirty) {
        this.modal = "Leave editor?";
        this.leaving = true;
        return;
      }
      this.classReturn = undefined;
    this.editing = undefined;
      return;
    }
    if (this.preview) {
      this.preview = "";
      return;
    }
    this.hooks.close();
  }
  back() {
    this.handle("back");
  }
  handle(key: string) {
    this.remember();
    this.notice = "";
    const [op, v] = key.split(":"),
      k = Number(v);
    const d = this.current;
    const oldModal = this.modal;
    this.modal = "";
    const field = (name: string) =>
      this.root.querySelector<HTMLInputElement>(name)!.value.trim();
    const readSeed = () => {
      const value =
        this.root.querySelector<HTMLInputElement>("#labSeed")!.valueAsNumber;
      if (!Number.isInteger(value) || value < 0 || value > 4294967295)
        throw Error("Use a seed between 0 and 4294967295.");
      return value;
    };
    const name = () => {
      const text = field("#name");
      if (!text) throw Error("Enter a deck name.");
      return text;
    };
    const custom = (value: string) => {
      const match = this.data.decks.find((x) => x.id === value);
      if (!match) throw Error("Deck unavailable");
      return match;
    };
    const list = (value: string) =>
      this.lists.find((x) => x.id === value) ?? custom(value);
    const copy = (deck: Deck) => ({
      ...structuredClone(deck),
      id: id(),
      name: deck.name.slice(0, 31) + " copy",
    });
    try {
      if (
        this.deleted &&
        ![
          "restore",
          "back",
          "cancel",
          "clearBook",
          "mine",
          "starters",
        ].includes(op)
      )
        this.deleted = undefined;
      if (
        this.data.draft &&
        !this.editing &&
        ["buildBoss","new", "edit", "manage", "duplicate", "copy", "importList"].includes(
          op,
        )
      ) {
        this.modal = "Recover unsaved deck?";
        return this.paint();
      }
      switch (op) {
        case "viewChain": this.modal="Complete Ride Chain";break;
        case "fillChain":
        case "replaceChain": {
          const plan=chainPreview(d!,op==="replaceChain");
          if(plan.blocked||!plan.change)throw Error("Check Ride copy limits.");
          this.replace(plan.next);
          this.modal="Boss guide";
          break;
        }
        case "returnClass":
          if(this.classReturn){
            this.filters.search=this.classReturn.query;
            this.offsets.set("pool",this.classReturn.scroll);
            this.cursor=this.classReturn.key;this.modal="Card details";
            this.classReturn=undefined;
          } break;
        case "class0":case "class1":case "class2":{
          this.classReturn={key:k,query:this.filters.search,scroll:this.offsets.get("pool")??0};
          const field=(["race","clan","nation"] as const)[Number(op.slice(-1))];
          this.filters.search=field+':"'+cards[k][field]+'"';
          this.offsets.delete("pool");break;
        }
        case "unfilter":this.filters.search=withoutClause(this.filters.search,k);this.offsets.delete("pool");break;
        case "bossPicker": this.modal="Choose a boss";break;
        case "buildBoss": this.edit(startBoss(k,id()),true); this.modal="Boss guide";break;
        case "bossGuide": this.modal="Boss guide";break;
        case "packagePreview": this.modal="Proposed list";break;
        case "applyPackage": this.replace(fillPackage(d!).next);break;
        case "bossAdd": {
          const result=propose(d!,"Main",k);
          if(!result.next)throw Error(result.reason);
          this.replace(result.next);this.modal="Boss guide";break;
        }
        case "bookFavorites":
          this.favoritesOnly = !this.favoritesOnly;
          this.offsets.delete("shelf");
          break;
        case "favoriteCard":
          toggleFavorite(k);
          this.modal = oldModal;
          break;
        case "analysis":
          this.modal = "Analysis";
          break;
        case "draftAnalyze":
        case "practiceDraft":
          if (this.editing && !problem(this.editing))
            return void this.openDraftTool(
              op === "draftAnalyze",
              structuredClone(this.editing),
            );
          break;
        case "hand":
        case "newHand":
        case "resetHand":
        case "setSeed": {
          const seed =
            op === "setSeed"
              ? readSeed()
              : op === "resetHand"
                ? this.hand!.seed
                : crypto.getRandomValues(new Uint32Array(1))[0];
          this.hand = new HandLab(d!, seed, this.lists);
          this.modal = "Test Hand";
          break;
        }
        case "chooseHand":
          this.hand!.toggle(k);
          this.modal = "Test Hand";
          break;
        case "handPractice":
          this.hand!.practice(k);
          this.modal="Test Hand";
          break;
        case "handCompare":
          this.hand!.compare(k, readSeed());
          this.modal="Test Hand";
          break;
        case "commitHand":
          this.hand!.commit();
          this.modal = "Test Hand";
          break;
        case "trial":
          this.hand!.test(k === 1000 ? 1000 : 100, readSeed());
          this.modal = "Test Hand";
          break;
        case "organize":
          this.modal = "Organize deck";
          break;
        case "organizeApply": {
          const next = {
            ...d!,
            notes: field("#labNotes"),
            folder: field("#labFolder"),
            favorite:
              this.root.querySelector<HTMLInputElement>("#labFavorite")!
                .checked,
          };
          if (this.editing) this.replace(next);
          else this.put(next);
          break;
        }
        case "snapshot":
        case "revisions":
          if (op === "snapshot") snapshot(d!,this.root.querySelector<HTMLInputElement>("#versionLabel")?.value);
          this.snapshots = revisions(d!.id);
          this.modal = "Revisions";
          break;
        case "compareRevision":
        case "compareDeck":
          this.compare =
            op === "compareDeck" ? list(v) : this.snapshots[k].deck;
          this.modal = "Compare";
          break;
        case "branchList":
          if(!this.compare)throw Error("Select a version first.");
          if(this.persist({decks:[...this.data.decks,copy(this.compare)]})){
            this.notice="Copy saved in My decks. Current list unchanged.";
          }
          break;
        case "restoreRevision":
          if (this.editing && this.compare?.id === this.editing.id) {
            snapshot(this.editing,"Before restore");
            this.replace(structuredClone(this.compare));
            this.section("Main");
          }
          break;
        case "exportList":
          this.modal = "Export deck";
          break;
        case "downloadList":
          downloadList(d!);
          this.modal = oldModal;
          break;
        case "copyList": {
          const code =
            this.root.querySelector<HTMLTextAreaElement>("#labCode")!;
          code.select();
          navigator.clipboard?.writeText(code.value).then(
            () => {
              if (code.isConnected)
                this.root.querySelector('[data-ui="copyList"]')!.textContent =
                  "Copied";
            },
            () => code.select(),
          );
          this.modal = oldModal;
          return;
        }
        case "importList":
        case "importAgain":
          if (op === "importList") this.importText = "";
          this.modal = "Import deck";
          break;
        case "previewImport":
          this.importText = field("#labInput");
          this.pendingImport = importList(this.importText, id());
          this.modal = "Preview import";
          break;
        case "acceptImport": {
          if (
            oldModal !== "Preview import" ||
            !this.pendingImport ||
            this.lists.some((x) => x.id === this.pendingImport!.id)
          )
            throw Error("Preview the deck again.");
          const imported = this.pendingImport;
          this.edit(imported,true);
          this.pendingImport = undefined;
          break;
        }
        case "cancel":
          if (oldModal === "Swap out") this.repair = undefined;
          this.leaving = false;
          break;
        case "back":
          this.modal = oldModal;
          this.onBack();
          break;
        case "recover":
          this.edit(this.data.draft!, true);
          break;
        case "discardDraft":
          if (!this.persist({ draft: undefined })) this.modal = oldModal;
          break;
        case "mine":
        case "starters":
          this.starters = op === "starters";
          this.clearFilters();
          this.offsets.delete("shelf");
          break;
        case "clearBook":
          this.clearFilters();
          break;
        case "deck":
          this.target = this.preview = list(v).id;
          this.offsets.delete("preview");
          break;
        case "manage":
          if (v) this.target = custom(v).id;
          this.modal = "Manage deck";
          break;
        case "new":
          this.modal = "New deck";
          break;
        case "templates":
          this.modal = v === "starter" ? "Copy a starter" : "Duplicate my deck";
          break;
        case "create": {
          const nation = field('[data-studio="deckNation"]');
          this.edit(
            {
              id: id(),
              nation,
              name: name(),
              team: teams.find((t) => packs[t].nation === nation) ?? teams[0],
              ride: [0, 0, 0, 0],
              units: [],
              g: [],
            },
            true,
          );
          if (v) this.section(v);
          break;
        }
        case "edit":
        case "copy": {
          const from = list(v),
            fresh = op === "copy" || builtins.includes(from);
          this.edit(fresh ? copy(from) : from, fresh);
          if (fresh) this.baseline = from;
          break;
        }
        case "duplicate": {
          const next = copy(d!);
          if (this.put(next)) this.preview = next.id;
          break;
        }
        case "use": {
          const deck = list(v);
          if (problem(deck)) throw Error(problem(deck));
          if (this.picker) {
            this.fight = deck.id;
            return this.hooks.use(deck.id);
          }
          if (this.persist({ equipped: deck.id })) {
            this.preview = "";
            this.state = "All";
          }
          break;
        }
        case "rename":
          this.modal = "Rename";
          break;
        case "saveAs":
          this.modal = "Save as copy";
          break;
        case "renameSave": {
          const next = { ...d!, name: name() };
          if (oldModal === "Save as copy") {
            next.id = id();
            if (this.put(next)) this.history = new History();
          } else if (this.editing) this.replace(next);
          else this.put(next);
          break;
        }
        case "cover":
          if (!v) this.modal = "Choose cover";
          else if (keys(d!).includes(k)) {
            const next = { ...d!, cover: k };
            if (this.editing) this.replace(next);
            else this.put(next);
          }
          break;
        case "delete":
          custom(d!.id);
          this.modal = "Delete deck?";
          break;
        case "remove": {
          if (oldModal !== "Delete deck?" || v !== d?.id) break;
          const change = removal(
            this.data,
            v,
            this.fight,
            this.data.equipped === v ? field("#replacement") : undefined,
          );
          if (this.persist(change.changes)) {
            this.deleted = change;
            this.fight = change.fight;
            this.classReturn = undefined;
    this.editing = undefined;
            this.preview = this.target = "";
            this.dirty = false;
          }
          break;
        }
        case "restore": {
          const action = this.deleted?.restore(this.data, this.fight);
          if (action && this.persist(action.changes)) {
            this.fight = action.fight;
            this.deleted = undefined;
          }
          break;
        }
        case "inspect":
          this.cursor = k;
          this.modal = "Card details";
          break;
        case "review":
          this.modal = "Review deck";
          break;
        case "fix": {
          const issue = review(d!)[k];
          this.section(issue.slot);
          const remove =
            (issue.id === "main" || issue.slot === "G") &&
            issue.excess > 0 &&
            !issue.focus;
          this.tab = remove ? "list" : "cards";
          if (remove) {
            this.notice = issue.message;
            break;
          }
          this.repair = issue;
          if (
            issue.id === "trigger" &&
            issue.excess < 0 &&
            totals(d!).main >= rules.main
          )
            this.modal = "Swap out";
          else if (!issue.slot.startsWith("Ride") && issue.focus)
            this.out = issue.focus;
          break;
        }
        case "browse":
          this.section(
            v === "Ride"
              ? "Ride" +
                  Math.max(
                    0,
                    d!.ride.findIndex((x) => !x),
                  )
              : v,
          );
          this.tab = v === "Ride" ? "list" : "cards";
          break;
        case "switch":
          this.tab = v;
          break;
        case "reset":
          this.resetPool();
          break;
        case "filters":
          this.modal = "Filters";
          break;
        case "apply": {
          this.advanced = readAdvanced(this.root);
          this.root
            .querySelectorAll<HTMLSelectElement>(".filterFields select")
            .forEach((el) => {
              this.filters[el.dataset.studio as keyof typeof baseFilters] =
                el.value;
            });
          this.inDeck =
            this.root.querySelector<HTMLInputElement>("#inDeck")!.checked;
          this.offsets.delete("pool");
          break;
        }
        case "swapMenu":
          this.repair = undefined;
          this.modal = "Swap out";
          break;
        case "swap": {
          const repair = this.repair;
          this.out = v ? k : this.cursor;
          this.tab = "cards";
          this.resetPool();
          if (oldModal === "Swap out") this.repair = repair;
          break;
        }
        case "cancelSwap":
          this.repair = undefined;
          this.out = undefined;
          break;
        case "plus":
        case "confirmSwap": {
          const to = op === "plus" ? k : this.cursor;
          const proposal = propose(d!, this.slot, to, this.out);
          if (!proposal.next) throw Error(proposal.reason);
          if (op === "plus" && this.out) {
            this.cursor = to;
            this.modal = "Confirm swap";
            break;
          }
          this.replace(proposal.next);
          this.repair = undefined;
          this.out = undefined;
          break;
        }
        case "minus":
        case "clearRide": {
          this.repair = undefined;
          this.out = undefined;
          const next = structuredClone(d!);
          editCard(
            next,
            op === "clearRide" && v ? "Ride" + v : this.slot,
            k,
            -1,
          );
          this.replace(next);
          break;
        }
        case "undo":
        case "redo": {
          this.repair = undefined;
          this.editing = this.history.move(d!, op === "redo");
          this.out = undefined;
          this.checkpoint();
          break;
        }
        case "save":
        case "equip":
          this.saveList(op === "equip");
          break;
        case "leave":
          if (this.persist({ draft: undefined })) {
            this.classReturn = undefined;
    this.editing = undefined;
            this.dirty = false;
            this.starters = false;
          }
          break;
        case "test":
          if (!problem(d!)) return this.hooks.test(structuredClone(d!));
          break;
      }
    } catch (error) {
      this.notice =
        error instanceof Error ? error.message : "Unable to continue";
      this.modal = oldModal;
    }
    if (this.root.querySelector(".studio")) {
      if (
        oldModal === "Test Hand" &&
        this.modal === oldModal &&
        !this.notice &&
        !this.root.querySelector(".studioToast")
      ) {
        // Keep the illustrated catalog and current deck mounted during hand practice.
        const panel = this.root.querySelector<HTMLElement>(".labHand")!;
        panel.outerHTML = this.hand!.html();
        if (op === "trial")
          this.root.querySelector<HTMLInputElement>("#labSeed")!.value = String(
            this.hand!.results!.seed,
          );
        const selector =
          op === "chooseHand"
            ? '[data-ui="chooseHand:' + k + '"]'
            : '[data-ui="resetHand"]';
        this.root
          .querySelector<HTMLElement>(selector)
          ?.focus({ preventScroll: true });
      } else this.paint();
      if (op === "trial" || op === "handCompare")
        this.root
          .querySelector(".labReport")
          ?.scrollIntoView({ block: "nearest" });
      if (op === "fix" && d) {
        const focus = review(d)[k]?.focus;
        if (focus) {
          const node = this.root.querySelector<HTMLElement>(
            '[data-scroll="list"] [data-ui="inspect:' + focus + '"]',
          );
          node?.scrollIntoView({ block: "center" });
          node?.closest("article")?.classList.add("repairFocus");
        }
      }
    }
  }
}
