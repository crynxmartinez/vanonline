import { btn, view, select } from "../layout";
import { presentations, chooseMode } from "../../cinema";
import { menu } from "../state";
import { data } from "../../hub";

export function settings() {
  const p = data.prefs;
  const toggle = (
    k:
      | "mute"
      | "stepEffects"
      | "reduced"
      | "shake"
      | "hints"
      | "warnRide"
      | "warnAttack"
      | "warnReplace"
      | "warnDiscard"
      | "warnLethal"
      | "confirm",
    label: string,
  ) =>
    btn(
      "toggle:" + k,
      label + "<b>" + (p[k] ? "On" : "Off") + "</b>",
      p[k] ? "current" : "",
    );
  return view(
    "Settings",
    "Saved on device",
    `<div class="summary prefs"><h3>Audio</h3>${toggle("mute", "Mute all")}<label>Sound effects <output>${p.volume}%</output><input id="volume" type="range" min="0" max="100" value="${p.volume}"></label><small>Music · Disabled &nbsp; / &nbsp; Voice · Disabled</small>${btn("defaults", "Restore defaults")}<h3>Warn before</h3>${toggle("warnRide", "Skipping a ride") + toggle("warnAttack", "Leaving attacks unused") + toggle("warnReplace", "Replacing an Ally") + toggle("warnDiscard", "Discarding a Sentinel") + toggle("warnLethal", "Risking lethal damage")}</div>
 <div class="summary prefs"><h3>Gameplay</h3>
 ${select("Presentation","presentation",[...presentations],chooseMode({...p,reduced:false}))}
 ${p.presentation==="Learning"?toggle("stepEffects","Step through effects · offline"):""}
 ${select("Animation speed", "speed", ["0.5", "1", "1.5", "2"], String(p.speed))}
 ${toggle("reduced", "Reduced motion") + toggle("hints", "Skill explanations") + toggle("confirm", "Confirm attacks") + toggle("shake", "Screen shake")}</div>`,
    menu.settingsBack ? "" : "Settings",
    btn("report", "Report &amp; feedback", "cta"),
  );
}
