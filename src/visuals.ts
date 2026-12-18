import { info, number, type Card } from "./cards";
import type { Trigger } from "./index-set";
import critical from "../docs/unit-frames-mobile/Field/Trigger/icons/Critical.svg";
import draw from "../docs/unit-frames-mobile/Field/Trigger/icons/Draw.svg";
import heal from "../docs/unit-frames-mobile/Field/Trigger/icons/Heal.svg";
import stand from "../docs/unit-frames-mobile/Field/Trigger/icons/Stand.svg";
import front from "../docs/unit-frames-mobile/Field/Trigger/icons/Front.svg";
import { nation } from "./workshop";

const icons: Record<Trigger, string> = {
  Critical: critical,
  Draw: draw,
  Stand: stand,
  Heal: heal,
  Front: front,
};

export function triggerIcon(type: Trigger) {
  return `<img class="frameTrigger" src="${icons[type]}" alt="" data-trigger="${type}" draggable="false">`;
}

const frames = import.meta.glob<string>(
  [
    "../docs/unit-frames-mobile/Field/*.webp",
    "../docs/unit-frames-mobile/Field/Grade3/*.webp",
    "../docs/unit-frames-mobile/Field/Trigger/*.webp",
    "!../docs/unit-frames-mobile/Field/**/Preview.webp",
  ],
  { eager: true, import: "default", query: "?url" },
);

export function frameForClan(clan: string, grade: number, trigger?: Trigger) {
  const variant = trigger ? "Trigger/" : grade === 3 ? "Grade3/" : "";
  return frames[
    `../docs/unit-frames-mobile/Field/${variant}${nation(clan)}.webp`
  ];
}

export const escapeText = (s: unknown) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function unitIdentity({ race, clan, nation, dinosaur,key }: ReturnType<typeof info>, clickable=false) {
  if(clickable)return '<small class="unitIdentity">'+[race,clan,nation].map((value,i)=>`<button type="button" data-ui="class${i}:${key}">${escapeText(value)}</button>`).join(" / ")+(dinosaur?" · Counts as Dinosaur":"")+"</small>";
  const tag = dinosaur ? " · Counts as Dinosaur" : "";
  return `<small class="unitIdentity"><span>${escapeText(race)}</span> / ${escapeText(clan)} / ${escapeText(nation)}${tag}</small>`;
}
const assets = import.meta.glob<string>("./art/*.{webp,png,svg}", {
  eager: true,
  import: "default",
  query: "?url",
});
const thumbnails = import.meta.glob<string>("./thumbs/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});
export function artworkUrl(key: string, lazy = false) {
  return (
    (lazy ? thumbnails["./thumbs/" + key + ".webp"] : undefined) ??
    ["webp", "png", "svg"]
      .map((ext) => assets["./art/" + key + "." + ext])
      .find(Boolean)
  );
}
export function artwork(key: string, fallback: string, lazy = false) {
  const src = artworkUrl(key, lazy);
  return src
    ? `<img class="artLayer" src="${src}" alt=""${lazy ? ' loading="lazy"' : ""}>`
    : fallback;
}
const shape = (key: number, lazy: boolean) => {
  const c = info(sample(key));
  const tint =
    c.clan === "Kagero"
      ? "ember"
      : c.clan === "Royal Paladin"
        ? "sky"
        : "violet";
  return `<span class="sigil ${tint} variant${key % 4}" data-art-key="${key}">${artwork("card-" + key, '<i class="geo g' + c.grade + '"></i>', lazy)}<span>${String(key).padStart(3, "0")}</span></span>`;
};
// Field units use the upright live combat readout. Guards use shield badges.
export function tile(
  c: Card,
  view: "full" | "field" | "guard" | "deck" | "deckDetail" | "library" = "full",
  live?: { power: number; critical: number },
) {
  const d = info(c);
  const label = short(c);
  const title =
    view === "deck" || view === "deckDetail"
      ? d.name.slice(0, d.name.indexOf(",") + 1)
      : "";
  const heading = title
    ? `<span class="frameTitle" style="font-size:${Math.min(9.4, 193 / title.length)}cqw">${escapeText(title)}</span> `
    : "";
  const showStats = view !== "guard";
  const current = live?.power ?? d.power;
  const change = current > d.power ? " raisedPower" : current < d.power ? " lowerPower" : "";
  const frame = frameForClan(d.clan, d.grade, d.trigger);
  const power = Number.isFinite(current) ? number(current) : "—";
  const stats =
    (showStats ? `, ${power} power` : "") +
    (d.grade !== 3 ? `, ${number(d.guard)} shield` : "");
  const shield =
    d.grade === 3
      ? ""
      : `<span class="frameShield">${d.guard ? d.guard + "K" : "0"}</span>`;
  const trigger = d.trigger ? triggerIcon(d.trigger) : "";
  return `<span class="picture" role="img" aria-label="${escapeText(d.name)}, grade ${d.grade}${stats}${d.trigger ? ", " + d.trigger : ""}">
    ${shape(c.key, view === "library" || view === "deck")}
    ${frame ? `<img class="unitFrame" src="${frame}" alt="" draggable="false">` : ""}
    <span class="frameGrade">${d.grade}</span>${trigger}
    ${shield}
    <span class="frameName" style="font-size:${Math.min(11.6, 174 / label.length)}cqw">${heading}${escapeText(label)}</span>
    ${
      showStats
        ? `<span class="framePower${change}">${power}</span>
    <span class="frameCrit">${live?.critical ?? 1}</span>`
        : ""
    }
  </span>`;
}
export function portrait(
  c: Card,
  copies = 0,
  status = "",
  view: "full" | "deck" | "library" = "full",
  live?: { power: number; critical: number },
) {
  return `<span class="cardPortrait"><span class="cardImage">${tile(c, view)}${copies > 1 ? `<strong class="copyCount">×${copies}</strong>` : ""}</span>${status ? `<span class="artStatus">${escapeText(status)}</span>` : ""}</span>`;
}
// In this set a comma separates the title from the printed character name.
export const short = (c: Card) => {
  const name = info(c).name;
  return name.slice(name.indexOf(",") + 1).trim() || name;
};
export const sample = (key: number) => ({ key, id: "entry-" + key });

export function face(key: number, view: "full" | "deckDetail" = "full") {
  return `<span class="face">${tile(sample(key), view)}</span>`;
}
export const ico = (id: string) =>
  `<i class="icon" style="mask-image:url('./${id}.svg')"></i>`;
export function crest(key: number, artKey = "seal-" + key) {
  const h =
    key === 4 ? 9 : key === 9 ? 270 : key === 42 ? 162 : key === 47 ? 42 : 195;
  const blades = [0, 1, 2, 3, 4, 5, 6, 7]
    .map(
      (i) =>
        `<g transform="rotate(${45 * i}) scale(${i % 2 ? ".64" : "1"})"><path fill="currentColor" d="M0 -167 L28 -61 L0 -20 L-28 -61Z"/><path fill="white" d="M0 -167 L0 -20 L-28 -61Z"/><path fill="#062048" d="M0 -146 L0 -26 L22 -61Z"/><path fill="currentColor" d="M0 -126 L0 -34 L12 -59Z"/></g>`,
    )
    .join("");
  const core =
    key === 4
      ? "M-82 -44L0 -100L82 -44L0 103Z"
      : key === 9
        ? "M0 -105 L91 0L0 105L-91 0Z"
        : key === 42
          ? "M0 -96L90 68H-90Z"
          : "M0 -92L83 -43L83 43L0 92L-83 43L-83 -43Z";
  return `<span class="seal" style="--h:${h}" aria-hidden="true">${artwork(
    artKey.startsWith("profile-") ? "card-" + key : artKey,
    `<svg viewBox="-200 -200 400 400" fill="none">
 <g stroke="currentColor"><circle r="191" stroke-dasharray="1 6" stroke-width="5"/><circle r="184"/><circle r="176" stroke-width="3" stroke-dasharray="100 9 12 17"/><circle r="147" stroke-dasharray="3 8" stroke-width="8"/><circle r="135"/><circle r="115" stroke-width="2"/><path d="M0 -188L188 0 0 188 -188 0Z M-133 -133H133V133H-133Z" opacity=".6"/></g>
 <g transform="rotate(${(h % 17) - 9})">${blades}<path d="${core}" fill="#071941" stroke="white" stroke-width="3"/><path d="${core}" transform="scale(.85)" fill="currentColor"/><path d="${core}" transform="scale(.72)" fill="#03132f"/><path fill="#ffd784" d="M0 -60L12 -12L53 0L12 12L0 60L-12 12L-53 0L-12 -12Z"/><path fill="white" d="M0 -60V0H-53L-12 -12Z M53 0H0V60L12 12Z"/></g></svg>`,
  )}</span>`;
}
export function horizon() {
  return `<div class="skyline" aria-hidden="true">${Array.from({ length: 86 }, (_, i) => `<i style="height:${11 + ((i * 57) % 37) + (i % 11 === 0 ? 29 : 0)}%;width:${0.6 + (i % 5) * 0.21}%"></i>`).join("")}</div>`;
}
