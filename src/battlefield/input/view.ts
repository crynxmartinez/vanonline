import { ui } from "../state";
import { root } from "../../hub";
import { sample } from "../../visuals";
import { openOptions } from "../replay";
import { storeSession } from "../lifecycle";
import { extraInput } from "../extra-dialog";
import { Click } from "../interact";
import { render } from "../render";
import { inspect } from "../selection";

/** While a combat scene plays, only a few keys may cut through; the rest just end the scene. */
export function sceneGate(key: string): boolean {
  if (!ui.cancelScene) return false;
  const live = ui.liveLayer;
  // The pre-resolution board is still mounted. Its stale buttons must
  // neither submit again nor dismiss a block on a second tap.
  const allowed = live || /^(effectCard|buff|power):/.test(key) ||
    ["options","close","stopReplay","player","speed","video","prevFrame","nextFrame","zone:Fight log"].includes(key);
  if (ui.sceneFrame && !allowed && key !== "finishScene") return true;
  ui.cancelScene();
  return !allowed;
}

/** Inspection, previews, log filters, cost clearing and power breakdowns. */
export function viewInput({ key, type, value, index, s }: Click): boolean {
  if (key === "close" && ui.preview) {
    ui.preview = undefined;
    render(s);
    const drawer = root.querySelector("aside");
    if (drawer) drawer.scrollTop = ui.previewScroll;
    if (ui.inspectReturn) root.querySelector<HTMLElement>('[data-action="' + CSS.escape(ui.inspectReturn) + '"]')?.focus({preventScroll:true});
    ui.inspectReturn = "";
    return true;
  }
  if (key === "inspectMode" || ui.inspectMode && key === "close") {
    ui.inspectMode = !ui.inspectMode;
    ui.playing = false;
    render(s);
    return true;
  }
  if (ui.inspectMode && /^(unit|hand):/.test(key)) {
    ui.inspectMode = false;
    ui.inspectReturn = key;
    ui.preview = inspect(s,key);
    render(s);
    return true;
  }
  ui.inspectMode = false;
  if(type==="buff"||type==="effectCard"){
    ui.playing=false;
    ui.preview=type==="buff"?s.players[+value]?.field[+index]??undefined:sample(+value);
    render(s);
    return true;
  }
  if(key==="options"&&!ui.playback&&!ui.options){openOptions(s);return true;}
  if(ui.zone==="Fight log"&&type==="filterEvents"){ui.turnOnly=!ui.turnOnly;render(s);return true;}
  if(ui.zone==="Fight log"&&type==="eventCard"){ui.preview=sample(Number(value));render(s);return true;}
  if ((key === "clearCost" || key === "close") && ui.paymentIds.length && !ui.options && !ui.preview && !ui.zone && !ui.inspectingPower) {
    ui.paymentIds = [];
    if (ui.picker) ui.picker.selected = undefined;
    storeSession();
    render(s);
    return true;
  }
  if (extraInput(key, s)) return true;
  if (ui.inspectingPower) {
    const was = ui.inspectingPower;
    ui.inspectingPower = undefined;
    render(s);
    root
      .querySelector<HTMLElement>('[data-action="power:' + was + '"]')
      ?.focus({ preventScroll: true });
    return true;
  }
  if (type === "power" && (value === "attack" || value === "defense")) {
    ui.playing = false;
    ui.inspectingPower = value;
    render(s);
    return true;
  }
  return false;
}
