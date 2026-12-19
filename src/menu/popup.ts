import { menu } from "./state";
import { escapeText as esc, sample, artwork, crest } from "../visuals";
import { matchReport } from "../match-report";
import { btn, deckArt, box } from "./layout";
import { progressPage } from "../progress-ui";
import { equipped } from "./pages/fight";
import { rules, info } from "../cards";
import { data } from "../hub";

export function popup() {
  if (!menu.modal) return "";
  let content = "";
  const input = (value: string) =>
    `<input aria-label="Name" id="name" maxlength="24" value="${esc(value)}" placeholder="Enter a name">`;
  switch (menu.modal) {
    case "Match report":
      content=matchReport(data,data.history[menu.historyIndex],btn);
      break;
    case "Progress":
      content=progressPage(data,equipped());
      break;
    case "Export private replay?":
      content =
        "<p>This file contains both deck lists, hidden decisions and the shuffle seed. Share only after the match with people you trust.</p>" +
        btn("download", "Save JSON", "cta");
      break;
    case rules.version:
      content = `<p>All cards from ${rules.eras.join(", ")} use the same Legacy Prem rules. You can mix clans within one nation. Named cards still require an exact match.</p>
        <p><b>Deck</b> · ${rules.main} Main, ${rules.rides} Ride and up to ${rules.gMax} G cards. One GB8 maximum. Include ${rules.triggers} triggers across Main and Ride.</p>
        <p><b>Battle</b> · Grade 3 starts at ${rules.base3}K. Triggers give +${rules.trigger}K. A qualifying Persona Ride draws one card.</p>
        <p>Ignore Limit Break and Generation Break thresholds. Pay costs and meet other conditions. Over Triggers, Energy skills and Imaginary Gift skills are excluded.</p>`;
      break;
    case "Profile": {
      const options = [...new Set([data.profile.art, deckArt(equipped()), 1, 42, 4, 9, 47, 3002, 4001, 4008, 5009, 7001])].slice(0, 10);
      content =
        `<label class="profileName" for="name">Display name ${input(data.profile.name)}</label>
         <div id="profileError" role="alert"></div>
         <div class="avatars" role="group" aria-label="Choose a portrait">${options.map((k) =>
           `<button type="button" class="key${menu.selectedArt === k ? " current" : ""}" data-ui="art:${k}" aria-label="${esc(info(sample(k)).name)}" aria-pressed="${menu.selectedArt === k}">${artwork("card-" + k, crest(k), true)}</button>`
         ).join("")}</div>` +
        btn("profileSave", "Save profile", "cta");
      break;
    }
    case "Delete replay?":
      content = btn("removeReplay", "Delete result and replay", "danger");
      break;
    case "Replace saved match?":
      content =
        "<p>Your previous unfinished match will be lost.</p>" +
        btn("replace", "Start new match", "danger");
      break;
    default:
      content = "<p>" + esc(menu.message) + "</p>";
  }
  return box(
    menu.modal,
    content +
      btn("cancel", menu.modal === "Leave editor?" ? "Keep editing" : "Back"),
  );
}
