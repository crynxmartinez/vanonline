import { escapeText as esc, ico, crest } from "../visuals";
import { menu } from "./state";
import { campaignTitle } from "../campaign";
import { progressChip } from "../progress-ui";
import { builtins, type Deck } from "../workshop";
import { cover } from "../deck-tools";
import { data } from "../hub";

export const tabs = ["Home", "Fight", "Decks", "Cards", "Player", "Settings"];
export const icons = [
  "gem",
  "swords",
  "layers",
  "book-open",
  "users",
  "square-arrow-up",
];
export const btn = (id: string, content: string, cls = "", disabled = false) =>
  `<button type="button" data-ui="${esc(id)}" class="key ${cls}" ${disabled ? "disabled" : ""}>${content}</button>`;
export const header = (title: string, sub = "", right = "") =>
  `<div class="cap">${btn("back", "‹", "return")}<h2>${esc(title)}</h2><small>${esc(sub)}</small>${right}</div>`;
export const nav = (active = menu.page) =>
  `<nav>${tabs.map((t, i) => btn(t, ico(icons[i]) + t, t === active ? "current" : "")).join("")}</nav>`;
export function playerTitle() {
  const title = campaignTitle();
  return title ? `<small>${esc(title)}</small>` : "";
}
export const nameBar = () =>
  `<div class="cap">${btn("profile", crest(data.profile.art, "profile-" + data.profile.art) + " " + esc(data.profile.name), "identity")}${playerTitle()}${progressChip(data)}${btn("mute", data.prefs.mute ? "Sound off" : "Sound on", "flat")}</div>`;
export const titleLogo = `<div class="wordmark">VAN<span>ONLINE</span><small>✦ &nbsp; L E G A C Y &nbsp; P R E M &nbsp; ✦</small></div>`;
export const view = (
  title: string,
  sub: string,
  body: string,
  active = menu.page,
  right = "",
) =>
  header(title, sub, right) +
  `<div class="bodyGrid">${body}</div>` +
  (active ? nav(active) : "");
export const box = (title: string, html: string) =>
  `<div class="veil"><section role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${html}</section></div>`;
export const rows = (list: string[], id: string, selected: number) =>
  `<div class="stackRows">${list.map((t, i) => btn(id + ":" + i, t + " <span>›</span>", selected === i ? "current" : "")).join("")}</div>`;
export const select = (label: string, id: string, opts: string[], val: string) =>
  `<label>${label}<select data-filter="${id}">${opts.map((t) => `<option ${val === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
export const badge = (s: string) => `<em class="flag">${esc(s)}</em>`;
export const makeId = () => crypto.randomUUID();
export const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const decks = () => [...builtins, ...data.decks];
export const byId = (id: string) => decks().find((d) => d.id === id) ?? builtins[0];
export const deckArt = (d: Deck) => cover(d) || 1;
export const difficulties = ["Beginner", "Intermediate", "Advanced", "Expert"];
