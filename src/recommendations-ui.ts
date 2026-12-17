import { cards, serial } from "./cards";
import { artwork, escapeText as esc } from "./visuals";
import { problem, type Deck } from "./workshop";
import { revisions } from "./lab-lists";
import { recommendations } from "./recommendations";
import {
  measure,
  preset,
  routes,
  zones,
  type Report,
  type Settings,
  type Piece,
} from "./analyzer";
import "./recommendations.css";

const guides = [
  {
    style: "Combo finisher",
    level: "Advanced",
    keys: [2, 4024, 2017, 5003],
    redraw: "Keep one of each Blaster. Gancelot can trade for Blade.",
    opening:
      "Ride Kay and Star Call Trumpeter. Find the missing Blaster, call both, then attack with Blade before Majesty absorbs them.",
    budget:
      "Save Flip 2 for Star Call. Majesty needs both named Allies on the field.",
    counter:
      "A rival can retire an exposed Blaster. Wait to call the pair together.",
    fallback:
      "Boost Silent Tom and close against a hand heavy on grade 0 guards.",
  },
  {
    style: "Stand pressure",
    level: "Intermediate",
    keys: [5005, 5038, 5039],
    redraw: "Keep a spare The End and Burning Horn. Return extra grade 3s.",
    opening:
      "Follow the Ride Deck. Call Burning Horn in front once Overlord is your Persona. Attack the Persona to enable a second swing.",
    budget:
      "Keep Flip 2 and another The End in hand. After attacking the Persona, Stand with full drive even if guarded. With Overlord in Soul, gain 5,000 Power and 1 Critical.",
    counter:
      "Watch the second attack. Keep enough shield for the extra Critical.",
    fallback:
      "Use Burning Horn for a second lane of pressure and keep the spare for next turn.",
  },
  {
    style: "Stand the column",
    level: "Intermediate",
    keys: [4008, 4076, 4019],
    redraw: "Keep Dancing Wolf. The Ride Deck supplies Blaukluger and Stern.",
    opening:
      "Ride Blaupanzer, then Blaukluger. Ride Stern over it and call Dancing Wolf behind Stern. Boost the first attack into the Persona.",
    budget:
      "Save Flip 2 and two discards, or Flip 1 and a spare Stern. On a hit, Stand both. With Blaukluger in Soul, Wolf gains 5,000 plus its own 3,000. Stern gets drive -1.",
    counter:
      "Guarding denies the Stand. With Blaukluger in Soul, you can return the booster on a miss.",
    fallback:
      "Keep the discards for guarding and use a side column to finish the turn.",
  },
  {
    style: "Drive calls",
    level: "Easy",
    keys: [2009, 2001, 2023],
    redraw:
      "Keep a booster and return excess grade 3s so more remain in the deck.",
    opening:
      "Ride through grade 2. Leave a front circle empty for Seifried. Attack with the Persona while that circle is free.",
    budget:
      "No Flip for the drive call. You need an open circle and a compatible grade 2 or 3 check.",
    counter:
      "A guard can stop damage. The drive call still works without a hit.",
    fallback:
      "Without a grade 2 or 3 check, rely on the other front Ally and save the open call for next turn.",
  },
  {
    style: "Replace rested Allies",
    level: "Intermediate",
    keys: [5009, 5021, 4016],
    redraw: "Keep one spare Maiden of Trailing Rose and an early attacker.",
    opening:
      "Follow the Ride Deck. Attack with side columns before Rose so a successful call can replace a Rested Ally.",
    budget:
      "Save Flip 1 and another Rose. On a Persona hit look at the top five, call up to two to distinct circles, then shuffle. Your grade 0 Allies gain 3,000. Call a grade 0 this way to give a higher-grade Ally 5,000.",
    counter:
      "A guard denies the whole sequence. Leave a strong Ally ready if you expect it.",
    fallback:
      "Keep the spare and protect your current field when the available calls are weaker.",
  },
  {
    style: "Ride chain",
    level: "Advanced",
    keys: [7002, 7011, 7024, 7005],
    redraw:
      "Keep another Top Idol and inexpensive Allies. Cadet can look for a Riviere.",
    opening:
      "Ride Mermaid Idol, Super Idol and Top Idol in order. Call three Allies and lead with the Persona so the power bonuses matter.",
    budget:
      "Hold Flip 1 and another Top Idol, or Flip 2. After a Persona hit, give up to three Allies 5,000 each. On a miss, discard two other cards to ride a spare Top Idol as Stand with drive -1.",
    counter:
      "If blocked, discard two to ride a grade 3 Riviere from hand as Stand with drive -1.",
    fallback:
      "Use the extra ride draws for guarding or build a Pearl Sisters column.",
  },
];
const button = (action: string, label: string, style = "") =>
  `<button type="button" class="key ${style}" data-combo="${action}">${esc(label)}</button>`;

export function details(index: number, practice: boolean) {
  const d = recommendations[index],
    guide = guides[index];
  const line = (name: string, value: string) =>
    `<p><b>${name}</b> ${esc(value)}</p>`;
  const list = (keys: number[]) =>
    keys.map((k) => esc(cards[k].name)).join(" · ");
  return `<div class="comboInfo">
    <div class="comboCover">${artwork("card-" + d.cover, "")}</div>
    <div><small>${esc(d.nation)} · ${guide.style} · ${guide.level}</small>
      <h2>${esc(d.name)}</h2>
      ${line("Key pieces", list(guide.keys))}
      ${line("Mulligan", guide.redraw)}${line("Opening", guide.opening)}
      ${line("Budget", guide.budget)}${line("Counterplay", guide.counter)}${line("Fallback", guide.fallback)}
      <details><summary>View list · 50 Main / 4 Ride / ${d.g.length} G</summary>
        <p>Ride · ${list(d.ride)}</p>
        ${d.units.map(([k, n]) => `<p>${n} × ${esc(cards[k].name)} · ${serial(k)}</p>`).join("")}
      </details>
    </div>
  </div>
  <div class="comboActions">${button("try", "Try vs AI", "cta")}${button("copy", "Copy & Edit")}
    ${button("analyze", "Analyze")}${practice ? button("practice", "Practice Combo") : ""}
  </div>`;
}

export function buildsFor(saved: Deck[]) {
  const decks = [...recommendations],
    labels = decks.map((d) => "Original · " + d.name);
  let warning = "";
  for (const d of saved) {
    if (!problem(d)) {
      decks.push(d);
      labels.push("Saved · " + d.name);
    }
    try {
      for (const rev of revisions(d.id)) {
        if (problem(rev.deck)) continue;
        decks.push(rev.deck);
        labels.push(
          rev.deck.name + " · " + new Date(rev.stamp).toLocaleString(),
        );
      }
    } catch {
      warning = "Some revision history could not be read.";
    }
  }
  return { decks, labels, warning };
}
type Builds = ReturnType<typeof buildsFor>;
export function draftComparison(draft: Deck, saved: Deck[]) {
  const issue = problem(draft);
  if (issue) throw Error(issue);
  const builds = buildsFor(saved);
  const compare = builds.decks.findIndex((d) => d.id === draft.id);
  const route = routes.findIndex((r) => r.boss === draft.ride[3]);
  // A guaranteed Ride alone says little. Include a spare when the deck runs one.
  const spare = draft.units.some(([key]) => key === draft.ride[3]);
  const settings: Settings =
    route >= 0
      ? preset(route)
      : {
          ...preset(0),
          boss: 0,
          pieces: [{ zone: "Persona", keys: [draft.ride[3]], count: 1 }],
        };
  const selected = builds.decks.push(structuredClone(draft)) - 1;
  if (route < 0 && spare)
    settings.pieces.push({ zone: "hand", keys: [draft.ride[3]], count: 1 });
  builds.labels.push("Draft · " + draft.name);
  return { ...builds, selected, compare, settings };
}
function select(
  label: string,
  name: string,
  values: readonly (string | number)[],
  value: string | number,
  format: (v: string | number) => string = String,
) {
  return `<label>${label}<select name="${name}">${values
    .map(
      (v) =>
        `<option value="${v}" ${value === v ? "selected" : ""}>${esc(format(v))}</option>`,
    )
    .join("")}</select></label>`;
}
function row(i: number, piece: Piece, keys: number[]) {
  const title = (v: string | number) =>
    v ? `${cards[+v].name} · ${serial(+v)}` : "None";
  return `<div class="comboRow" data-piece>
    ${select("Card", "card", keys, piece.keys[0], title)}
    ${select("Or", "alt", [0, ...keys], piece.keys[1] ?? 0, title)}
    ${select("Min", "count", [1, 2, 3, 4], piece.count)}
    ${select("Zone", "zone", zones, piece.zone)}
    <button type="button" class="key" aria-label="Remove piece ${i + 1}" data-combo="remove">×</button>
  </div>`;
}

export function analyzerView(
  builds: Builds,
  index: number,
  settings: Settings,
  compare = -1,
) {
  const ids = builds.decks.map((_, i) => i),
    label = (v: string | number) =>
      +v < 0 ? "No comparison" : builds.labels[+v];
  const keys = [
    ...new Set(
      builds.decks.flatMap((d) => [...d.ride, ...d.units.map(([k]) => k)]),
    ),
  ].sort((a, b) => cards[a].name.localeCompare(cards[b].name));
  const route = routes.find((r) => r.boss === settings.boss);
  return `<div class="comboSetup">
    <div class="comboGrid">
      ${select("Build A", "build", ids, index, label)}
      ${select("Build B", "compare", [-1, ...ids], compare, label)}
    </div>
    <small>Only legal builds and revisions are listed. Both use the same settings and seeds. ${builds.warning}</small>
    <div class="comboGrid">
      ${select("Route", "route", [...routes.map((r) => r.boss), 0], settings.boss, (v) => (v ? cards[+v].name : "Pieces only"))}
      ${select("By", "deadline", [0, 1, 2, 3, 4], settings.deadline, (v) => (v ? "My turn " + v + " · Main" : "Kept five"))}
      ${select("I play", "first", [0, 1], settings.first, (v) => (v ? "Second" : "First"))}
      ${select(
        "Redraw",
        "policy",
        ["keep", "default", "none"],
        settings.mulligan,
        (v) =>
          v === "keep"
            ? "Keep named"
            : v === "default"
              ? "Default · return G3 & triggers"
              : "No mulligan",
      )}
    </div>
    <p class="comboCost">${route ? route.cost : "Pieces only · costs and the attack are unmeasured."}</p>
    <small>Each row needs distinct copies. Hand pieces are kept aside in addition to discard costs. Changing route resets the rows.</small>
    <div class="comboPieces">${settings.pieces.map((p, i) => row(i, p, keys)).join("")}</div>
    <div class="comboTools">
      ${button("add", "+ Piece")}
      <label>Seed <input type="number" name="seed" value="721" step="1" min="0" max="4294967295" required></label>
      ${button("100", "Run 100", "cta")}${button("1000", "Run 1,000")}${button("cancel", "Cancel")}
    </div>
    <div class="comboStatus" role="status"></div>
    <div class="comboResults"></div>
    <details><summary>How trials work</summary>
      <p>One seeded shuffle per trial. Keep named keeps all Hand or Ally choices and named spares, returning the rest. Kept five is after redraw, before drawing. Otherwise check your Main phases through the deadline and count a trial once. Ride means remaining Ride Deck. Grade 0 begins as Persona.</p>
      <p>Ride from the Ride Deck, discarding non-pieces first. Use visible ride searches, Gancelot and Star Call for Majesty. Call requested Allies into empty circles and fill to three for Riviere. Decline other optional skills where possible. Take the first other mandatory choice. No Strides or early attacks of your own.</p>
      <p>The Royal Paladin starter keeps five, rides, fills a booster and one side column and attacks your Persona until you have two damage. You pass guard. Actual checks and healing affect the budget. Going first changes the available attacks.</p>
      <p>Start means a legal Persona attack with the route’s costs ready before checks. Test hit costs separately on a copy. No hit is guaranteed. Seifried still needs a grade 2 or 3 drive. Rose’s calls are unmeasured. Results describe this policy only. Zero observed starts do not prove impossibility or predict wins.</p>
      <p>95% Wilson intervals show sampling uncertainty among evaluated trials. Unsupported decisions are excluded. Both builds use paired seeds, so the intervals describe each build separately.</p>
    </details>
  </div>`;
}

function stat(name: string, n: number, total: number) {
  if (!total) return "";
  const p = n / total,
    z = 1.96,
    a = (z * z) / total;
  const center = (p + a / 2) / (1 + a),
    spread = (z * Math.sqrt((p * (1 - p) + a / 4) / total)) / (1 + a);
  const pct = (x: number) =>
    (Math.max(0, Math.min(1, x)) * 100).toFixed(1) + "%";
  return `<p>${name} · <b>${n}/${total} (${pct(p)})</b>
    <small>95% interval · ${pct(center - spread)} – ${pct(center + spread)}</small></p>`;
}
export function reportView(report: Report, label: string, settings: Settings) {
  const { pieces, start, conditional, evaluated, skipped, reasons } = report;
  const sample = (name: string, example: Report["success"]) =>
    example
      ? `<p><b>${name}</b> · Deal ${example.seed}<br>${example.opening.map((k) => esc(cards[k].name)).join(" · ")}<br>${esc(example.reason)}</p>`
      : "";
  const condition =
    settings.boss === 2009
      ? "Starts needing a grade 2 or 3 drive"
      : "Starts requiring a hit";
  return `<section><h3>${esc(label)}</h3>
    <small>${evaluated} evaluated · ${skipped} unmeasured</small>
    ${stat("Pieces found", pieces, evaluated)}
    ${
      settings.boss
        ? stat("Can pay and start", start, evaluated) +
          stat(
            condition,
            settings.boss === 2009 ? start : conditional,
            evaluated,
          )
        : "<p>Start and response unmeasured · pieces only</p>"
    }
    ${Object.entries(reasons)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, v]) => `<p>${v} × ${esc(k)}</p>`)
      .join("")}
    ${evaluated ? `<details><summary>Sample kept hands</summary>${sample("Success", report.success)}${sample("Miss", report.failure)}</details>` : "<p>No measured paths.</p>"}
  </section>`;
}

type Hooks = {
  draft?: Deck;
  saved: Deck[];
  exit: () => void;
  copy: (deck: Deck) => void;
  tryAI: (deck: Deck) => void;
  practice?: (index: number) => void;
};
export function mountRecommendations(
  root: HTMLElement,
  hooks: Hooks,
  index = 2,
) {
  const page = document.createElement("section");
  page.className = "console comboPage";
  root.className = "menuRoot";
  root.replaceChildren(page);
  const draft = hooks.draft && draftComparison(hooks.draft, hooks.saved);
  const builds = draft ?? buildsFor(hooks.saved);
  let analyzing = !!draft,
    run: AbortController | undefined;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const field = (name: string, container: HTMLElement = page) =>
    container.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[name="${name}"]`,
    )!;
  const status = (text: string) => {
    find(".comboStatus").textContent = text;
  };
  function cancel(message = "") {
    run?.abort();
    run = undefined;
    if (page.querySelector(".comboResults")) {
      find(".comboResults").replaceChildren();
      find('[data-combo="cancel"]').hidden = true;
      status(message);
    }
  }
  function paint() {
    cancel();
    page.innerHTML = `<div class="comboTitle">${button("back", "‹ Back")}
      <h2>${analyzing ? "Combo Analyzer" : "Recommended decks"}</h2></div>
      ${
        analyzing
          ? analyzerView(
              builds,
              draft?.selected ?? index,
              draft?.settings ?? preset(index),
              draft?.compare,
            )
          : `
      <div class="comboLibrary"><div class="comboList">${recommendations
        .map(
          (d, i) =>
            `<button class="key ${index === i ? "current" : ""}" aria-pressed="${index === i}" data-combo="open-${i}">
          <span>${artwork("card-" + d.cover, "", true)}</span>
          <span>${esc(d.name)}<small>${esc(d.nation)}</small></span>
        </button>`,
        )
        .join("")}</div>
      <div class="comboDetail">${details(index, !!hooks.practice)}</div></div>`
      }`;
    if (analyzing) cancel();
    find(analyzing ? '[data-combo="back"]' : ".current").focus({
      preventScroll: true,
    });
  }
  function cleanup() {
    cancel();
    window.removeEventListener("keydown", key, true);
    page.remove();
  }
  function back() {
    if (analyzing && !draft) {
      analyzing = false;
      paint();
    } else {
      cleanup();
      hooks.exit();
    }
  }
  function key(e: KeyboardEvent) {
    if (e.key !== "Escape" || e.repeat) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    back();
  }
  function read(): Settings {
    const pieces = Array.from(
      page.querySelectorAll<HTMLElement>("[data-piece]"),
      (r) => ({
        zone: field("zone", r).value as Piece["zone"],
        keys: [+field("card", r).value, +field("alt", r).value].filter(Boolean),
        count: +field("count", r).value,
      }),
    );
    return {
      boss: +field("route").value,
      pieces,
      first: field("first").value === "0" ? 0 : 1,
      deadline: +field("deadline").value,
      mulligan: field("policy").value as Settings["mulligan"],
    };
  }
  function updateRows(settings: Settings) {
    const draft = document.createElement("div");
    draft.innerHTML = analyzerView(builds, index, settings);
    for (const selector of [".comboPieces", ".comboCost"])
      find(selector).replaceWith(draft.querySelector(selector)!);
  }
  async function calculate(n: 100 | 1000) {
    cancel();
    const input = field("seed");
    if (!input.reportValidity()) return;
    const seed = +input.value,
      settings = read();
    const ids = [+field("build").value, +field("compare").value].filter(
      (i) => i >= 0,
    );
    if (!settings.pieces.length) return status("Add a piece to measure.");
    if (!settings.deadline && settings.boss)
      return status(
        "Choose Pieces only to check the kept five, or select a turn for the attack.",
      );
    const job = new AbortController();
    run = job;
    find('[data-combo="cancel"]').hidden = false;
    const base = `Seed ${seed} · ${n.toLocaleString()} trials per build`;
    status(base);
    try {
      const reports = await measure(
        ids.map((i) => builds.decks[i]),
        settings,
        seed,
        n,
        job.signal,
        (done) => status(`${base} · ${done}/${n}`),
      );
      if (run !== job || !page.isConnected) return;
      status(base + " · Complete");
      find(".comboResults").innerHTML = reports
        .map((r, i) =>
          reportView(
            r,
            (i === 0 ? "A · " : "B · ") + builds.labels[ids[i]],
            settings,
          ),
        )
        .join("");
      find(".comboResults").scrollIntoView({ block: "start" });
    } catch {
      if (!job.signal.aborted)
        status("Could not finish these trials. Check the build and settings.");
    } finally {
      if (run === job) {
        run = undefined;
        find('[data-combo="cancel"]').hidden = true;
      }
    }
  }
  page.addEventListener("input", () => cancel());
  page.addEventListener("change", (e) => {
    cancel();
    if (e.target === field("route")) {
      const route = routes.findIndex((r) => r.boss === +field("route").value);
      const settings = read();
      updateRows(route < 0 ? settings : preset(route));
    }
  });
  page.addEventListener("click", (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-combo]",
    );
    const action = target?.dataset.combo;
    if (!action) return;
    if (action.startsWith("open-")) {
      index = +action.slice(5);
      return paint();
    }
    switch (action) {
      case "back":
        return back();
      case "analyze":
        analyzing = true;
        return paint();
      case "practice":
        cleanup();
        return hooks.practice?.(index);
      case "try":
        cleanup();
        return hooks.tryAI(structuredClone(recommendations[index]));
      case "copy":
        cleanup();
        return hooks.copy(structuredClone(recommendations[index]));
      case "cancel":
        return cancel("Canceled. No partial results shown.");
      case "remove":
        cancel();
        target?.closest("[data-piece]")?.remove();
        return;
      case "add": {
        cancel();
        const settings = read();
        if (settings.pieces.length >= 8)
          return status("Up to eight requirements per route.");
        const deck = builds.decks[+field("build").value];
        settings.pieces.push({
          zone: "hand",
          keys: [deck.units[0][0]],
          count: 1,
        });
        updateRows(settings);
        field("card", find(".comboRow:last-child")).focus();
        return;
      }
      case "100":
      case "1000":
        return void calculate(action === "100" ? 100 : 1000);
    }
  });
  window.addEventListener("keydown", key, true);
  paint();
  return cleanup;
}
