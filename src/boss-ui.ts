import { cards, number, serial } from "./cards";
import { bossPlan } from "./ai-plans";
import { bossKeys } from "./eligibility";
import { partners, resources, fillPackage, chainFor } from "./boss-workshop";
import { totals, propose } from "./deck-tools";
import { artwork, escapeText as esc } from "./visuals";
import type { Deck } from "./workshop";
const btn = (key: string, label: string, primary = false) =>
  `<button class="key ${primary ? "cta" : ""}" data-ui="${key}">${esc(label)}</button>`;
const portrait = (k: number) =>
  `<span>${artwork("card-" + k, "", true)}</span>`;
export const bossButton = (key: number) =>
  bossKeys.has(key) ? btn("buildBoss:" + key, "Build Around", true) : "";
export function bossPicker() {
  return (
    `<div class="bossLab"><p>Select a Persona to start a new draft. Other Grade 3s remain available in the editor.</p>` +
    [...new Set([...bossKeys].map((k) => cards[k].nation))]
      .map(
        (n) =>
          `<details><summary>${esc(n)}</summary>${[...bossKeys]
            .filter((k) => cards[k].nation === n)
            .map(
              (k) =>
                `<button class="relationRow" data-ui="buildBoss:${k}">${portrait(k)}<span><b>${esc(cards[k].name)}</b>${serial(k)} · ${esc(cards[k].clan)}${chainFor(k) ? " · Ride chain" : ""}</span></button>`,
            )
            .join("")}</details>`,
      )
      .join("") +
    "</div>"
  );
}
export function resourcePanel(d: Deck) {
  const r = resources(d),
    t = totals(d);
  return `<details class="bossLab"><summary>Resources · ${t.main} Main · ${number(t.shield)} shield</summary>
 <p>${[...t.grades].map(([g, n]) => "G" + g + " ×" + n).join(" · ")} · ${t.triggers} triggers</p><p>${esc(r.races)}</p>
 <h4>Possible payments</h4>${r.demand.map((x) => "<p>" + esc(x) + "</p>").join("") || "None"}
 <h4>Conditional Counter Flip and Essence sources</h4>${r.supply.map((x) => "<p>" + esc(x) + "</p>").join("") || "None"}</details>`;
}
export function guide(d: Deck) {
  const b = d.ride[3],
    c = cards[b];
  const rows = partners(d),
    plan = bossPlan(b);
  return `<div class="bossLab"><div class="bossHero">${portrait(b)}<div><h3>${esc(c.name)}</h3>
 ${chainFor(b) ? btn("viewChain", "Complete Ride Chain") : ""} ${btn("packagePreview", "Preview full list", true)} ${btn("inspect:" + b, "Read skills")}
 ${plan ? `<p>${esc([plan.setup, plan.ride, plan.resources, plan.targets, plan.finish].join(" "))}</p>` : ""}
 </div></div>${resourcePanel(d)}
 <details><summary>Strategy · ${esc(c.clan)}</summary>${c.skills.map((a) => "<p>" + esc(a.text) + "</p>").join("")}</details>
 <p>Suggestions by effect and copies missing. Review costs before adding.</p>
 ${[...new Set(rows.map((r) => r.group))]
   .map(
     (group) =>
       `<details ${group === "Ride chain" ? "open" : ""}><summary>${group}</summary>${rows
         .filter((r) => r.group === group)
         .map((r) => {
           const { reason } = propose(d, "Main", r.key);
           return `<div class="relationRow">${portrait(r.key)}<span><b>${esc(cards[r.key].name)} · G${cards[r.key].grade}</b>${esc(r.reason)}
 <br>${btn("inspect:" + r.key, "Details")} ${reason ? esc(reason) : btn("bossAdd:" + r.key, "+ Main", true)}</span></div>`;
         })
         .join("")}</details>`,
   )
   .join("")}</div>`;
}
export function packagePreview(d: Deck) {
  const { next, warning } = fillPackage(d);
  return `<p>Keep every current card and fill free slots. Undo returns to your current list.</p>
 <p>${next.ride.map((k) => esc(cards[k]?.name ?? "Empty")).join(" → ")}</p>
 ${next.units.map(([k, n]) => `<div>${n} × ${esc(cards[k].name)} <small>+${n - (d.units.find((r) => r[0] === k)?.[1] ?? 0)}</small></div>`).join("")}
 ${resourcePanel(next)}<p>${esc(warning || "Legal · Ready for practice")}</p>${btn("applyPackage", "Apply to draft", true)}`;
}

import { chainPreview } from "./boss-workshop";
export function chainPanel(d: Deck) {
  const plan = chainPreview(d, true),
    empty = chainPreview(d);
  return `<div class="bossLab"><p>Review your Ride slots. Fill empty keeps all custom choices. Replace applies all four links.</p>
 <div class="bossLinks">${plan.steps
   .map(
     (
       { key, current, status, reason },
       i,
     ) => `<div class="relationRow">${portrait(key)}<span><b>G${i} · ${status} · ${esc(cards[key].name)}</b>
 ${current && current !== key ? "Currently " + esc(cards[current].name) : ""}
 ${reason ? "<p>" + esc(reason) + " · Remove a Main copy first.</p>" : ""}
 <details><summary>Link effects</summary>${cards[key].skills.map((s) => "<p>" + esc(s.text) + "</p>").join("")}</details></span></div>`,
   )
   .join("")}
 </div><p>${plan.copy ? "Main has a boss copy." : "No spare boss in Main. Add one to enable its discard option."} The copy must be in hand when paying.</p>
 ${empty.change && !empty.blocked ? btn("fillChain", "Fill empty", true) : ""}
 ${plan.change && !plan.blocked ? btn("replaceChain", "Apply reviewed replacements") : ""}</div>`;
}
