import { cards, number } from "./cards";
import { keys, review } from "./deck-tools";
import { soulBonus } from "./expansion-skills";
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

type Relation = [number, string];
const namedPieces = new Map<number, Relation[]>();
function requireCards(source: number, pieces: number[], reason: string) {
  namedPieces.set(source, [
    ...(namedPieces.get(source) ?? []),
    ...pieces.map((key): Relation => [key, reason]),
  ]);
}
for (const [key, [prev, n]] of soulBonus)
  requireCards(key, [prev], `In Soul, adds ${number(n)} Power to the Persona.`);
requireCards(
  5002,
  [2, 4024],
  "Move both Blaster Allies to Soul on attack for +10,000 Power. Both in Soul also give +2,000 Power and +1 Critical.",
);
requireCards(
  3006,
  [3007, 3073, 3039],
  "All three earlier forms must be in Soul to avoid losing 2,000 Power.",
);
requireCards(
  3018,
  [3064, 3067, 3037],
  "All three earlier forms must be in Soul to avoid losing 2,000 Power.",
);
requireCards(
  5,
  [14, 48, 24],
  "Vent one of each named card for Counter Flip all.",
);
requireCards(
  10,
  [2],
  "Searches for this card from hand and needs it in Soul for the Critical skill.",
);
requireCards(
  12,
  [3, 46],
  "Move these Allies and Llew to Soul to ride Blaster Blade from deck.",
);
requireCards(12, [2], "The exact ride target must be in Main.");
requireCards(44, [2], "Wingal grants extra Power when boosting this unit.");
requireCards(4047, [4024], "Adds 4,000 Power when boosting this unit.");

const support = new Map<number, Relation[]>();
const combos = new Map<number, Relation[]>();
const alternatives = new Map<number, Relation[]>();
function connect(
  map: Map<number, Relation[]>,
  source: number,
  target: number,
  why: string,
) {
  map.set(source, [...(map.get(source) ?? []), [target, why]]);
}
for (const [source, pieces] of namedPieces)
  for (const [key, reason] of pieces) connect(combos, key, source, reason);
for (const key of [5002, 2, 4024]) {
  connect(
    support,
    key,
    5016,
    "After boosting a Blaster that hits, move Brave to Soul to find a Blaster for your hand.",
  );
  connect(
    combos,
    5016,
    key,
    "A legal boost partner and search target for Wingal Brave.",
  );
  if (key !== 5002) {
    connect(
      support,
      key,
      5003,
      "Flip 2 on placement to call this grade 2 Blaster from deck.",
    );
    connect(
      support,
      5003,
      key,
      "A legal grade 2 Blaster to call from deck for Flip 2.",
    );
  }
}
connect(
  support,
  5002,
  5003,
  "Calls Blade or Dark from deck for Flip 2 to prepare Majesty’s attack.",
);
connect(
  combos,
  5003,
  5002,
  "Call a missing Blaster Ally before Majesty attacks.",
);
connect(
  combos,
  5002,
  5014,
  "Attacking as an Ally with a Blaster Persona gives Bedivere +3,000 Power.",
);
connect(support, 2, 10, "Return Gancelot from hand to deck to find Blade.");
connect(support, 4024, 4047, "Boosts Dark for an additional 4,000 Power.");
connect(
  alternatives,
  5002,
  4001,
  "Another Blaster Persona with a Soul bonus from Dark. Flip 2 and retire three Allies for Power and Critical.",
);
for (const key of [2, 4024])
  connect(
    alternatives,
    key,
    21,
    "A 10,000 Power grade 2 for an ordinary column. Cannot replace a named Blaster.",
  );
connect(
  alternatives,
  5003,
  1,
  "Alfred can call either grade 2 Blaster from deck for Flip 3.",
);
connect(
  alternatives,
  5016,
  3,
  "A different grade 0 starter that can call itself from Soul and recruit Llew or Flogal.",
);

export function relatedCards(key: number, links = false) {
  const groups = [
    ["Required pieces", namedPieces],
    ["Direct support", support],
    ["Useful combinations", combos],
    ["Alternatives", alternatives],
  ] as const;
  const body = groups
    .map(([label, map]) => {
      const rows = map.get(key);
      if (!rows) return "";
      return (
        `<h4>${label}</h4>` +
        rows
          .map(([k, why]) => {
            const name = esc(cards[k].name);
            return `<p>${links ? '<button class="key flat" data-ui="inspect:' + k + '">' + name + "</button>" : "<b>" + name + "</b>"} ${esc(why)}</p>`;
          })
          .join("")
      );
    })
    .join("");
  return body
    ? `<details class="labRelations"><summary>Related cards</summary>${body}</details>`
    : "";
}

export function analyze(d: Deck) {
  const warnings = new Set<string>();
  const available = new Set(keys(d).map((key) => cards[key].name));
  for (const key of keys(d)) {
    for (const [piece, why] of namedPieces.get(key) ?? [])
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
