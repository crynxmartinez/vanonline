import { ui } from "../state";
import { actor, legal } from "../../game";
import { root } from "../../hub";
import { commit } from "../commit";
import { PhantomDraft, phantomAct } from "../../payment";
import { resetUI } from "../lifecycle";
import { Click } from "../interact";
import { render } from "../render";

/** With an attack choice open, swallow everything except the keys that resolve or leave it. */
export function strikeLock({ key, type, s }: Click): boolean {
  if (!(ui.choices[0]?.kind === "strike" && !ui.zone && !ui.options && !ui.preview)) return false;
  if (key === "close" && !ui.pendingAttack) {
    ui.choices = [];
    render(s);
    return true;
  }
  return ![
    "close",
    "do",
    "strikeNow",
    "zone",
    "toggleCoach",
    "retryStep",
    "newExample",
    "retry",
    "exitTraining",
  ].includes(type);
}

/** The card picker gallery: select, inspect, clear filters or confirm. */
export function galleryInput({ type, value, s }: Click): boolean {
  if (!(
    type === "gallery" &&
    ui.picker?.state === s &&
    !ui.preview &&
    !ui.options &&
    !ui.playback &&
    !actor(s)
  )) return false;
  const picker = ui.picker;
  picker.scroll = root.querySelector(".pickGrid")?.scrollTop ?? 0;
  picker.focus = value;
  if (value === "confirm") {
    const move = picker.resolve(s);
    if (move) commit(s, move);
    return true;
  }
  if (value === "detail") ui.preview = picker.selected?.card;
  else if (value === "clear") {
    picker.grade = picker.search = "";
    picker.scroll = 0;
    picker.focus = String(picker.rows.indexOf(picker.selected!));
  } else if (picker.rows[+value])
    picker.selected =
      picker.rows[+value] === picker.selected
        ? undefined
        : picker.rows[+value];
  render(s);
  if (ui.preview)
    root.querySelector<HTMLElement>('.dialog [data-action="close"]')?.focus();
  if (value === "clear")
    root
      .querySelector('.pickCard[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest" });
  return true;
}

/** Phantom payments: choose flip or copy, toggle payments and confirm. */
export function phantomInput({ key, type, value, index, s }: Click): boolean {
  if (!(ui.phantom && !ui.options && !ui.preview && !ui.zone && !["zone","buff","effectCard"].includes(type))) return false;
  if (key === "close") {
    if (ui.phantom.route && ui.phantom.routes.length > 1) ui.phantom = new PhantomDraft(s, legal(s).find(m=>phantomAct(s,m))!);
    else resetUI();
  } else if (type==="phantom" && (value==="flip" || value==="copy")) ui.phantom.choose(value);
  else if (key==="phantom:confirm") {
    const batch = ui.phantom.prepare(s);
    if(batch) { commit(s,batch.events[0].move,true,batch); return true; }
  } else if (type==="pay") ui.phantom.toggle("flip",+value);
  else if (type==="hand") ui.phantom.toggle("copy",s.players[0].hand.findIndex(c=>c.id===value));
  else if (type==="unit" && value==="0") ui.phantom.toggle("ally",+index);
  render(s);
  return true;
}
