import { chooseMode } from "../cinema";
import { data } from "../hub";
import { type State, other, type Seat, names, actor, type Move } from "../game";
import { type Card, number, info, skillsFor, serial, rules, skillUsageKey } from "../cards";
import { interceptShield } from "../battle";
import { guardLabel, automaticCheck } from "../match";
import { ui } from "./state";
import { tile, unitIdentity, crest } from "../visuals";
import { skillList } from "../skill-ui";
import { opponents } from "../records";

export const presentation=()=>chooseMode(data.prefs,matchMedia("(prefers-reduced-motion: reduce)").matches);
export function shieldInPlay(s: State, c: Card) {
  if (s.attack?.shieldBonuses?.[c.id])
    return "+" + number(info(c).guard + s.attack.shieldBonuses[c.id]);
  return s.attack?.intercepts?.includes(c.id)
    ? "+" + number(interceptShield(s.players[other(s.active)], c))
    : guardLabel(c, s.attack?.perfectId);
}
export const redraw = new Set<string>();
export const detail = (c: Card, guarding?: string) => {
  const d = {...info(c),skills:skillsFor(c,!ui.game || !!ui.game.players[0].roundTwo,!ui.game || !!ui.game.players[0].approvedSet,!ui.game || !!ui.game.players[0].personaSet,!ui.game || !!ui.game.players[0].supportSet,!ui.game || !!ui.game.players[0].chainSet)};
  const stats = guarding
    ? shieldBadge(guarding) + " shield"
    : `${number(d.power)} power` +
      (d.grade === 3 && !d.guard ? "" : ` · ${number(d.guard)} shield`);
  return `<div class="inspect">${tile(c, guarding ? "guard" : "full")}<div><small>${serial(c.key)} · G${d.grade}</small><h3>${d.name}</h3>${unitIdentity(d)}${d.playable ? `<p>${stats}</p><small>${rules.version} · ${d.era}${d.practice ? " · Local adaptation" : ""}</small>${skillList(d.skills)}${remaining(c)}` : `<p>${d.trigger || "Unit"} · Index only</p>`}</div></div>`;
};
export const icon = (id: string) =>
  `<i class="icon" style="mask-image:url('./${id}.svg')"></i>`;
export const shieldBadge = (value: string) =>
  `<b class="shieldBadge">${icon("shield")}${value}</b>`;
export const pos = (x: number, y: number) => `left:${x / 21.6}%;top:${y / 10}%`;
export const action = (
  id: string,
  copy: string,
  cls = "",
  style = "",
  aria = "",
  owner?: Seat,
) =>
  `<button class="${cls}" data-action="${id}" ${owner !== undefined ? 'data-owner="' + owner + '"' : ""} style="${style}" ${aria ? 'aria-label="' + aria + '"' : ""}>${copy}</button>`;
export const pane = (title: string, body: string) =>
  `<div class="shade"><section class="dialog"><h2>${title}</h2>${body}</section></div>`;
export const backButton = () => action("close", "Back", "quiet");
export function badge(s: State, id: Seat) {
  const p = s.players[id];
  const art = id ? (ui.online ? ui.rivalArt : opponents[(ui.run ?? ui.playback)?.level ?? 1].art) : ((ui.run ?? ui.playback)?.profile.art ?? data.profile.art);
  return `<div class="profile side${id}"><div class="portrait">${crest(art, id && !ui.online ? undefined : "card-" + art)}</div><div><strong>${names[id]}</strong><small>${icon("hand")} ${p.hand.length} &nbsp; ${icon("layers")} ${p.deck.length}</small></div><div class="status"><span>${actor(s) === id ? (automaticCheck(s) ? "CHECKING" : id ? names[1] + " TO ACT" : "YOUR MOVE") : "WAITING"}</span>${ui.online ? `<small data-clock="${id}">LIVE</small>` : `<small>${id ? "AI" : "OFFLINE"}</small>`}</div></div>`;
}
export const slots = ["Left", "Persona", "Right", "Back L", "Back C", "Back R"];
export const isExerciseMove = (m: Move) =>
  ["legion", "limit", "generation", "order", "dress", "divine"].includes(
    m.kind,
  );
export function remaining(c: Card) {
  if (!ui.game) return "";
  const p = ui.game.players.find((p) => p.field.some((u) => u?.id === c.id));
  if (!p) return "";
  return skillsFor(c,!!p.roundTwo,!!p.approvedSet,!!p.personaSet,!!p.supportSet,!!p.chainSet).filter((a) => a.limit === "copy-turn")
    .map(
      (a) =>
        "<small>" +
        a.timing +
        " · " +
        (p.usedSkills?.includes(skillUsageKey(c,a)) ? 0 : 1) +
        " use left this turn</small>",
    )
    .join("");
}
