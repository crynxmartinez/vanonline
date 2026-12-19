import { filterAdvanced, advancedControls, favoriteButton, relatedCards } from "../../lab";
import { findInLibrary, libraryCards, nation, code, type Deck, typeOf } from "../../workshop";
import { menu } from "../state";
import { view, btn, select, decks, badge } from "../layout";
import { rules, info, number } from "../../cards";
import { escapeText as esc, portrait, sample, unitIdentity, artwork, face, triggerIcon } from "../../visuals";
import { chips } from "../../query-ui";
import { skillList } from "../../skill-ui";
import { bossButton } from "../../boss-ui";

export function library() {
  const ids = filterAdvanced(findInLibrary(menu.filters), menu.advanced);
  const unique = (a: string[]) => ["All", ...new Set(a)];
  return view(
    "Card library",
    ids.length + " results · " + rules.version,
    `<div class="summary filters"><input aria-label="Search cards" title="Search by name, race, clan, nation, skill or ID" id="search" type="search" placeholder="Name, race, skill or ID" value="${esc(menu.filters.search)}">
 ${chips(menu.filters.search)}${menu.classificationBack?btn("returnClass","Back to card"):""}
 ${select("Nation", "nation", unique(libraryCards.map((c) => nation(c.clan)).sort()), menu.filters.nation)}
 ${select(
   "Clan",
   "clan",
   unique(
     libraryCards
       .filter(
         (c) => menu.filters.nation === "All" || nation(c.clan) === menu.filters.nation,
       )
       .map((c) => c.clan)
       .sort(),
   ),
   menu.filters.clan,
 )}
 ${select("Race", "race", unique(libraryCards.map((c) => c.race).sort()), menu.filters.race)}
 ${select("Grade", "grade", ["All", "0", "1", "2", "3", "4"], menu.filters.grade)}
 ${select("Type", "type", ["All", "Unit", "Trigger", "Order", "G unit"], menu.filters.type)}
 ${select("Trigger", "trigger", unique(libraryCards.map((c) => c.trigger || "None")), menu.filters.trigger)}
 ${advancedControls(menu.advanced)}${btn("reset", "Clear filters")}</div>
 <div class="library rack">${ids.map((k) => btn("card:" + k, portrait(sample(k), 0, "", "library") + `<small>${code(k)}${!info({ key: k }).playable ? " · Preview" : info({ key: k }).practice ? " · Adapted" : ""}</small>`, "cardKey")).join("") || "<p>No matches. " + btn("reset", "Clear filters") + "</p>"}</div>`,
    "Cards",
  );
}
export function copies(d: Deck, key: number) {
  return (
    (d.units.find(([k]) => key === k)?.[1] || 0) +
    [...d.ride, ...d.g].filter((k) => k === key).length
  );
}
export function details() {
  const ids = filterAdvanced(findInLibrary(menu.filters), menu.advanced),
    idx = ids.indexOf(menu.cursor),
    c = info({ key: menu.cursor });
  if (menu.fullArt)
    return `<div class="fullArtView">
    <div>${btn("closeArt", "‹ Back", "flat")}<small>${code(menu.cursor)} · ${idx + 1} / ${ids.length}</small><h2>${esc(c.name)}</h2>
    ${unitIdentity(c,true)}</div>
    ${artwork("card-" + menu.cursor, face(menu.cursor))}
    <div>${btn("prev", "‹ Previous", "flat", idx <= 0)}${btn("next", "Next ›", "flat", idx >= ids.length - 1)}</div>
  </div>`;
  const lists = decks().filter((d) => copies(d, menu.cursor));
  return view(
    "Card details",
    idx + 1 + " / " + ids.length,
    `<div class="detailArt">${btn("prev", "‹", "flat", idx <= 0)}${face(menu.cursor)}${btn("next", "›", "flat", idx >= ids.length - 1)}</div>
 <div class="summary details">
 <div class="ruleMeta"><small>${rules.version} · ${code(menu.cursor)} · G${c.grade} · ${typeOf(menu.cursor)}${c.trigger ? ` · ${triggerIcon(c.trigger)}${c.trigger}` : ""}</small>${badge(c.practice ? "Legacy adaptation" : c.era + " · Starter")}</div><h2>${esc(c.name)}</h2>${unitIdentity(c,true)}
 <h3>${number(c.power)} Power &nbsp; ${c.grade === 3 && !c.guard ? "" : `${number(c.guard)} Shield &nbsp; `}${["", "Single drive", "Twin drive", "Triple drive"][c.drive]}</h3>
 ${skillList(c.skills)}${bossButton(menu.cursor)}${favoriteButton(menu.cursor)}${relatedCards(menu.cursor, true)}
 ${btn("fullArt", "View full art", c.playable ? "" : "cta")}
 ${c.playable ? btn("try", "Try in hand", "cta") + lists.map((d) => btn("linked:" + d.id, "View deck · " + esc(d.name))).join("") : ""}
 </div>`,
    "",
  );
}
