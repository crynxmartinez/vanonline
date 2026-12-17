import { cards, number } from "./cards";
import { keys, review } from "./deck-tools";
import { artwork } from "./visuals";
import { serial } from "./cards";
import { eligibleBranches, relations } from "./relationships";
import { escapeText as esc } from "./visuals";
import { allCards, type Deck } from "./workshop";

const favoritesKey = "vanonline.card-favorites.1";
function favorites() {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(favoritesKey) ?? "[]",
    );
    if (Array.isArray(saved))
      return new Set<number>(
        saved.filter((k) => Number.isSafeInteger(k) && cards[k]),
      );
  } catch {
    /* Disabled storage still allows browsing. */
  }
  return new Set<number>();
}
export function toggleFavorite(key: number) {
  if (!cards[key]) throw Error("Unknown card.");
  const next = favorites();
  if (!next.delete(key)) next.add(key);
  try {
    localStorage.setItem(favoritesKey, JSON.stringify([...next]));
  } catch {
    throw Error("Cannot save favorites. Check local storage.");
  }
}
export function favoriteButton(key: number) {
  const on = favorites().has(key);
  return `<button class="key" aria-pressed="${on}" data-ui="favoriteCard:${key}">${on ? "★ Favorited" : "☆ Favorite"}</button>`;
}

const effects: Record<string, RegExp> = {
  Draw: /\bdraw\b/i,
  Search: /\b(?:search|find)\b|\bcall\b[^.]*from (?:your )?deck/i,
  Retire: /\bretires?\b/i,
  Call: /\bcall\b/i,
  Power: /power\s*[+−-]/i,
  "Critical gain": /critical\s*\+/i,
  "Counter Flip": /counter flip/i,
  Essence: /\bessence\b/i,
  "Flip cost": /(?<!counter )\bflip\s+\d/i,
  "Vent cost": /\bvent\s+\d/i,
  "Discard cost": /\bdiscard\b/i,
};
const keywords = [
  "Boost",
  "Stand",
  "Rest",
  "Intercept",
  "Restraint",
  "Soul",
  "Blaster",
  "Raizer",
  "Tsukuyomi",
];
function indexCard(c: (typeof cards)[number]) {
  const tags = new Set<string>([
    "Power:" + number(c.power),
    "Shield:" + number(c.guard),
  ]);
  if (c.sentinel) tags.add("Trait:Sentinel");
  if (c.grade <= 1) tags.add("Keyword:Boost");
  if (c.grade === 2) tags.add("Keyword:Intercept");
  for (const skill of c.skills) {
    tags.add("Timing:" + skill.timing);
    tags.add("Zone:" + skill.zone);
    for (const [tag, pattern] of Object.entries(effects)) {
      const source = tag.endsWith(" cost")
        ? skill.cost + " " + (skill.text.match(/COST \[[^\]]+\]/)?.[0] ?? "")
        : skill.text;
      if (pattern.test(source)) tags.add("Effect:" + tag);
    }
  }
  const text = [c.name, ...c.skills.map((skill) => skill.text)].join(" ");
  for (const keyword of keywords)
    if (new RegExp("\\b" + keyword + "\\b", "i").test(text))
      tags.add("Keyword:" + keyword);
  return tags;
}
const index = new Map(allCards.map((c) => [c.key, indexCard(c)]));
const group = (tag: string) => tag.split(":")[0];
const options = [
  ...new Set([...index.values()].flatMap((tags) => [...tags])),
].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
export function advancedControls(selected: string[]) {
  const choices = [
    "Trait:Sentinel",
    "Saved:Favorites",
    ...options.filter((tag) => group(tag) !== "Trait"),
  ];
  const categories = ["Power", "Shield", "Timing", "Zone", "Keyword", "Effect"];
  const check = (tag: string) =>
    `<label><input type="checkbox" data-lab-filter value="${esc(tag)}" ${selected.includes(tag) ? "checked" : ""}>${esc(tag.split(":")[1])}</label>`;
  return `<details class="labFilters" ${selected.length ? "open" : ""}><summary>Advanced filters${selected.length ? " · " + selected.length : ""}</summary>
  <small>Match any option per group and all selected groups.</small><div>${choices.slice(0, 2).map(check).join("")}</div>
  ${categories
    .map(
      (title) =>
        `<div><b>${title === "Zone" ? "Skill zone" : title}</b>${choices
          .filter((tag) => group(tag) === title)
          .map(check)
          .join("")}</div>`,
    )
    .join("")}</details>`;
}
export function readAdvanced(root: ParentNode) {
  return Array.from(
    root.querySelectorAll<HTMLInputElement>("[data-lab-filter]:checked"),
    (el) => el.value,
  );
}
export function filterAdvanced(ids: number[], selected: string[]) {
  if (!selected.length) return ids;
  const saved = selected.includes("Saved:Favorites") ? favorites() : undefined;
  const tests = [...new Set(selected.map(group))].map((g) =>
    selected.filter((tag) => group(tag) === g),
  );
  return ids.filter((k) =>
    tests.every((set) =>
      set.some((tag) =>
        tag === "Saved:Favorites" ? saved?.has(k) : index.get(k)?.has(tag),
      ),
    ),
  );
}

export function relatedCards(key:number, links=false, draft?:Deck) {
  if(!links && !cards[key]) return ""; // Battle inspection only describes the board and actually revealed choices.
  function row(k:number,why:string){
    const name=cards[k].name;
    const copies=draft ? draft.units.reduce((n,[id,count])=>n+(cards[id]?.name===name?count:0),0)+draft.ride.filter(id=>cards[id]?.name===name).length : 0;
    return `<button class="relationRow" ${links?`data-ui="inspect:${k}"`:"disabled"}><span>${artwork("card-"+k,"",true)}</span><span><b>${esc(name)} · ${serial(k)}${draft?" · "+copies+"/4 by name":""}</b>${esc(why)}</span></button>`;
  }
  const lists=eligibleBranches(key).map(b=>`<details><summary>Show eligible cards · ${esc(b.label)} (${b.units.length})</summary>${b.units.map(c=>row(c.key,b.label)).join("")}</details>`).join("");
  const groups=["Required pieces","Direct support","Useful combinations","Alternatives"].map(label=>{
    const items=relations(key).filter(r=>r.group===label);
    return items.length?`<details><summary>${label} · ${items.length}</summary>${items.map(r=>row(r.key,r.why)).join("")}</details>`:"";
  }).join("");
  return lists||groups?`<details class="labRelations"><summary>Related cards</summary><small>Same nation · Printed requirements. Placement and skill conditions still apply.</small>${lists}${groups}</details>`:"";
}
export function analyze(d: Deck) {
  const warnings = new Set<string>();
  const available = new Set(keys(d).map((key) => cards[key].name));
  for (const key of keys(d)) {
    for (const {key:piece,why} of relations(key).filter(r=>r.group==="Required pieces"))
      if (
        !available.has(cards[piece].name) ||
        (key === 12 && piece === 2 && !d.units.some(([id]) => id === piece))
      )
        warnings.add(
          cards[key].name + " needs " + cards[piece].name + ". " + why,
        );
    if (
      cards[key].skills.some((s) => /discard another copy/i.test(s.text)) &&
      !d.units.some(
        ([id, n]) =>
          cards[id].name === cards[key].name && (n > 1 || d.ride.includes(key)),
      )
    )
      warnings.add(
        cards[key].name + " needs another copy in hand for its discard cost.",
      );
  }
  const section = (rows: [number, number][]) => {
    const count: Record<string, number> = {};
    const inc = (name: string, n: number) =>
      (count[name] = (count[name] ?? 0) + n);
    for (const [key, n] of rows) {
      if (!key) continue;
      inc("Cards", n);
      const c = cards[key];
      if (!c) continue;
      inc("Grade " + c.grade, n);
      inc("Shield", n * c.guard);
      if (c.trigger) {
        inc("Triggers", n);
        inc(c.trigger === "Draw" ? "Draw triggers" : c.trigger, n);
      }
      if (c.sentinel) inc("Sentinels", n);
      if (c.grade <= 1) inc("Boosters", n);
      for (const tag of index.get(key) ?? [])
        if (group(tag) === "Effect") inc(tag.slice(7), n);
    }
    return count;
  };
  return {
    warnings: [...warnings],
    errors: review(d).map((issue) => issue.message),
    zones: [
      section(d.units),
      section(d.ride.map((k) => [k, 1])),
      section(d.g.map((k) => [k, 1])),
    ],
  };
}
export function analysisView(d: Deck) {
  const { warnings, errors, zones } = analyze(d);
  const row = (item: string) =>
    `<tr><th scope="row">${item}</th>${zones.map((z) => `<td>${item === "Shield" ? number(z[item] ?? 0) : (z[item] ?? 0)}</td>`).join("")}</tr>`;
  const table = (items: string[]) =>
    `<table><thead><tr><th>Exact counts</th><th>Main</th><th>Ride</th><th>G</th></tr></thead><tbody>${items.map(row).join("")}</tbody></table>`;
  const messages = (lines: string[]) =>
    lines.map((line) => "<p>" + esc(line) + "</p>").join("") || "<p>None</p>";
  return `<div class="labAnalysis"><div>${table(["Cards", "Grade 0", "Grade 1", "Grade 2", "Grade 3", "Triggers", "Critical", "Draw triggers", "Stand", "Heal", "Front", "Shield", "Sentinels", "Boosters"])}
  </div><div>${table(["Counter Flip", "Essence", "Flip cost", "Vent cost", "Discard cost", "Draw", "Search", "Retire"])}
  <small>Skill categories count copies with matching text, including triggers and conditional effects. Cost rows count cards with that cost. Boosters include all grade 0–1 units.</small>
  <h3>Legality errors · ${errors.length}</h3>${messages(errors)}
  <h3>Named piece warnings · ${warnings.length}</h3>${messages(warnings)}
  <small>Checks recorded combinations only. Warnings do not affect legality.</small></div></div>`;
}
