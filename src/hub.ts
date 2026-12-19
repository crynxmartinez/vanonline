// Keep the original module evaluation order: imported stylesheets cascade in this order.
import "./roster";
import "./ranked";
import "./progress-ui";
import "./journey";
import "./report";
import "./campaign";
import "./campaign.css";
import "./challenges";
import "./match-report";
import "./review";
import "./replay-download";
import "./lab";
import "./skill-ui";
import "./cards";
import "./workshop";
import "./records";
import "./visuals";
import "./skyline.css";
import "./studio.css";
import "./boss-ui";
import "./player.css";
import "./player";
import "./studio";
import "./deck-tools";
import "./cinema";
import "./query-ui";
import "./card-query";
import "./ai-plans";
import "./recommendations-ui";
import "./online";


import { menu } from "./menu/state";
import { syncProgress } from "./progress-ui";
import { campaignPage, applyRewards, stars } from "./campaign";
import "./campaign.css";
import { challenges } from "./challenges";
import { importReplay } from "./review";
import { readAdvanced } from "./lab";
import { explainRule } from "./skill-ui";
import { nation, type Deck } from "./workshop";
import { loadData, saveData, fresh, type Run } from "./records";
import { escapeText as esc } from "./visuals";
import "./skyline.css";
import "./studio.css";
import "./player.css";
import { validPlayerName } from "./player";
import { Studio } from "./studio";


export const root = document.querySelector<HTMLElement>("#app")!;
export const data = (() => {
  try {
    return loadData();
  } catch {
    menu.readFailed = true;
    return fresh();
  }
})();
menu.selectedArt = data.profile.art;
export function save() {
  try {
    if (menu.readFailed) throw Error("Existing local data could not be read");
    saveData(data);
    document.querySelector("#storageWarning")?.remove();
    return true;
  } catch (e) {
    if (e instanceof Error && e.message.includes("newer")) menu.readFailed = true;
    if (!document.querySelector("#storageWarning"))
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div id="storageWarning" role="alert">Temporary play · Save unavailable. Free storage or allow site data. <button id="retrySave">Retry</button></div>',
      );
    if (menu.readFailed)
      document.querySelector("#storageWarning")!.innerHTML =
        'Storage changed or incompatible. Your previous save is protected. <button id="retrySave">Reload</button>';
    document.querySelector<HTMLElement>("#retrySave")!.onclick = () => {
      if (menu.readFailed) location.reload();
      else save();
    };
    return false;
  }
}
if (menu.readFailed) save();
import { chooseMode } from "./cinema";
export function motionPrefs() {
  const still=chooseMode(data.prefs,matchMedia("(prefers-reduced-motion: reduce)").matches)==="Reduced Motion";
  document.documentElement.classList.toggle("still", still);
  document.documentElement.classList.toggle(
    "shake",
    data.prefs.shake && !still,
  );
  document.documentElement.classList.toggle("brief", !data.prefs.hints);
  document.documentElement.style.setProperty(
    "--speed",
    String(data.prefs.speed),
  );
}
motionPrefs();
document.addEventListener("visibilitychange",()=>{if(document.hidden)silenceScene()});
import {aiProfiles,type AIProfile} from "./ai-plans";
import { silenceScene, sound } from "./menu/audio";
import { btn, nav, view, box, seed } from "./menu/layout";
import { vs, equipped, lobby, fight, matchup } from "./menu/pages/fight";
import { library, details } from "./menu/pages/library";
import { academy } from "./menu/pages/academy";
import { playerPage, historyPage } from "./menu/pages/player";
import { settings } from "./menu/pages/settings";
import { popup } from "./menu/popup";
import { kickoff, back, handle } from "./menu/handle";
export const studio = new Studio(root, data, {
  toolOpen: (value: boolean) => { menu.toolOpen = value },
  save,
  nav: () => nav("Decks"),
  close: () => go(menu.linked ? "Detail" : studio.picker ? "Setup" : "Home"),
  use: () => go("Setup"),
  test: (d) =>
    kickoff({
      ...vs(d),
      test: true,
    }),
});

export type Hooks = {
  online: (decks: Deck[], selected: string, ranked?: boolean) => void;
  launch: (r: Run) => void;
  training: (index: number, guided: boolean, card?: number) => void;
  replay: (r: Run, moments?: boolean,jump?:number) => void;
  challenge: (index: number) => void;
};
export function paint() {
  if (menu.page === "Decks") return studio.paint();
  const previous = (document.activeElement as HTMLElement)?.dataset.ui;
  root.className = "menuRoot";
  const html =
    menu.page === "Campaign"
      ? view("Campaign", "Offline", campaignPage(equipped().name), "Fight")
      : menu.page === "Challenges"
        ? view(
            "Challenges",
            "Practice · " +
              challenges.reduce((n, _, i) => n + stars(i), 0) +
              " / 10 stars",
            '<div class="challengeList">' +
              challenges
                .map((c, i) =>
                  btn(
                    "scenario:" + i,
                    "<b>" +
                      (i + 1) +
                      " · " +
                      esc(c.name) +
                      "</b><span>" +
                      esc(c.objective) +
                      "</span><strong>" +
                      "★".repeat(stars(i)) +
                      "☆".repeat(2 - stars(i)) +
                      "</strong>",
                  ),
                )
                .join("") +
              "</div>",
            "Fight",
          )
        : menu.page === "Title" || menu.page === "Home"
          ? lobby()
          : menu.page === "Fight" || menu.page === "Setup"
            ? fight()
            : menu.page === "Cards"
              ? library()
              : menu.page === "Detail"
                ? details()
                : menu.page === "Player"
                  ? playerPage()
                : menu.page === "History"
                  ? historyPage()
                  : menu.page === "Settings"
                    ? settings()
                    : menu.page === "Versus"
                      ? matchup(menu.pending!, false)
                      : menu.page === "Result"
                        ? matchup(menu.result!, true)
                        : academy();
  root.innerHTML = `<div class="console screen${menu.page}" ${menu.modal ? "inert" : ""}>${html}</div>${popup()}`;
  syncProgress(root);
  if (menu.page === "Cards") root.querySelector(".library")!.scrollTop = menu.lastList;
  if (menu.page === "History")
    root.querySelector(".history")!.scrollTop = menu.historyScroll;
  if (previous && !menu.modal)
    root
      .querySelector<HTMLElement>('[data-ui="' + CSS.escape(previous) + '"]')
      ?.focus({ preventScroll: true });
  if (menu.modal)
    root.querySelector<HTMLElement>(".veil input,.veil button")?.focus();
}
export function go(next: string) {
  menu.fullArt = false;
  if (!menu.settingsBack) applyRewards();
  menu.page = next;
  menu.modal = "";
  clearTimeout(menu.openingTimer);
  paint();
}
export function pop(text: string) {
  menu.modal = text;
  paint();
}
export function issue(error: unknown) {
  menu.message = error instanceof Error ? error.message : "Please try again.";
  pop("Unable to continue");
}
export function endScreen(r: Run) {
  menu.result = r;
  go("Result");
}
export function dismissMatchSettings(){
  menu.settingsBack=undefined;
}
export function settingsOverlay(back: () => void) {
  menu.settingsBack = back;
  go("Settings");
}
export function exitBoard(destination = "Home") {
  go(
    destination === "replay"
      ? menu.returnFromReplay
      : destination === "practice"
        ? menu.returnFromTraining
        : destination,
  );
}
export function mount(h: Hooks) {
  applyRewards();
  menu.hooks = h;
  root.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button || button.disabled) return;
    sound();
    if (button.dataset.rule) return explainRule(button);
    if (button.dataset.ui)
      try {
        handle(button.dataset.ui);
      } catch (error) {
        issue(error);
      }
  });
  root.addEventListener("input", (e) => {
    if(menu.toolOpen)return;
    const el = e.target as HTMLInputElement;
    if (menu.modal === "Profile" && el.id === "name" && validPlayerName(el.value))
      root.querySelector("#profileError")!.textContent = "";
    if (menu.page === "Decks") return studio.input(el);
    if (el.id === "search") {
      menu.filters.search = el.value;
      menu.lastList = 0;
      const pos = el.selectionStart;
      paint();
      const input = root.querySelector<HTMLInputElement>("#search")!;
      input.focus();
      input.setSelectionRange(pos, pos);
    }
    if (el.id === "volume") {
      data.prefs.volume = +el.value;
      root.querySelector("output")!.textContent = el.value + "%";
      save();
    }
  });
  root.addEventListener("change", (e) => {
    if(menu.toolOpen)return;
    const el = e.target as HTMLSelectElement,
      k = el.dataset.filter;
    if (menu.page === "Decks") return studio.change(el);
    if (el.id === "replayFile") {
      const file = (el as unknown as HTMLInputElement).files?.[0];
      if (!file) return;
      if (file.size > 1000000) return issue(Error("Replay exceeds 1 MB"));
      void file
        .text()
        .then((t) => {
          const r = importReplay(t);
          data.history.unshift(r);
          save();
          if (root.classList.contains("menuRoot")) paint();
        })
        .catch(issue);
      return;
    }
    if (el.id === "rival") {
      menu.rivalId = el.value;
      return paint();
    }
    if (el.id === "aiStyle" && aiProfiles.includes(el.value as AIProfile)) {
      menu.personality=el.value as AIProfile;
      return paint();
    }
    if (el.id === "difficulty") {
      menu.rank = Number(el.value);
      return paint();
    }
    if (k === "group") {
      menu.group = el.value;
      return paint();
    }
    if (el.hasAttribute("data-lab-filter")) {
      menu.advanced = readAdvanced(root);
      menu.lastList = 0;
      return paint();
    }
    if (!k) return;
    if (k === "history") {
      menu.filterHistory = el.value;
      menu.historyScroll = 0;
    } else if(k==="presentation"){
      data.prefs.presentation=chooseMode({presentation:el.value,reduced:false});
      data.prefs.reduced=false;
      motionPrefs();
      save();
    } else if (k === "speed") {
      data.prefs.speed = +el.value;
      motionPrefs();
      save();
    } else {
      if (
        k === "nation" &&
        el.value !== "All" &&
        menu.filters.clan !== "All" &&
        nation(menu.filters.clan) !== el.value
      )
        menu.filters.clan = "All";
      menu.filters[k as keyof typeof menu.filters] = el.value;
      menu.lastList = 0;
    }
    paint();
  });
  window.addEventListener("keydown", (e) => {
    if(menu.toolOpen)return;
    if (!root.classList.contains("menuRoot")) return;
    if (
      menu.page === "Detail" &&
      !menu.modal &&
      ["ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      e.preventDefault();
      return handle(e.key === "ArrowLeft" ? "prev" : "next");
    }
    if (e.key === "Escape") {
      e.preventDefault();
      back();
    }
    if (menu.page === "Title" && ["Enter", " "].includes(e.key) && !e.repeat) {
      e.preventDefault();
      go("Home");
    }
  });
  paint();
}
