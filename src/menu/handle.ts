import { type Run, beginRun, defaults } from "../records";
import { menu } from "./state";
import { tabs, decks, seed } from "./layout";
import { progressAction } from "../progress-ui";
import { equipped, libraryTool, sandboxTool, requestMatch, vs, defaultDeck, rival } from "./pages/fight";
import { openReport } from "../report";
import { problem, libraryFilters, findInLibrary } from "../workshop";
import { rankedEnabled, openRanked } from "../ranked";
import { toggleFavorite, filterAdvanced } from "../lab";
import { chooseReward, applyRewards, campaignStage } from "../campaign";
import { roster } from "../roster";
import { downloadReplay } from "../replay-download";
import { exportReplay } from "../review";
import { recordModes, validPlayerName } from "../player";
import { info, rules } from "../cards";
import { sample } from "../visuals";
import { withoutClause } from "../card-query";
import { go, data, root, issue, pop, studio, paint, save, motionPrefs } from "../hub";

export function kickoff(r: Run) {
  menu.pending = r;
  go("Versus");
  menu.openingTimer = window.setTimeout(
    () => handle("skipIntro"),
    data.prefs.reduced ? 500 : 1750,
  );
}
export function launch(r: Run) {
  clearTimeout(menu.openingTimer);
  root.className = "";
  try {
    menu.hooks.launch(r);
  } catch (e) {
    menu.page = menu.page === "Versus" ? "Setup" : "Home";
    issue(e);
  }
}
export function training(index: number, guided: boolean, key?: number) {
  menu.returnFromTraining = menu.page;
  root.className = "";
  menu.hooks.training(index, guided, key);
}
export function back(): void {
  if (menu.modal) return pop("");
  if (menu.settingsBack) {
    const cb = menu.settingsBack;
    menu.settingsBack = undefined;
    return cb();
  }
  if (menu.page === "Decks") return studio.back();
  if (menu.page === "Detail" && menu.fullArt) return handle("closeArt");
  if (menu.page === "Detail") return go("Cards");
  if (menu.page === "Versus" && menu.pending?.test) return go("Decks");
  if (menu.page === "Learn") return go(menu.fromLearn);
  if (menu.page === "Versus") return go("Setup");
  if (menu.page === "Title") return;
  go(
    (
      {
        Home: "Title",
        History: "Player",
        Setup: "Fight",
        Practice: "Fight",
        Challenges: "Fight",
        Campaign: "Fight",
      } as Record<string, string>
    )[menu.page] || "Home",
  );
}
export function handle(id: string) {
  const [op, v] = id.split(":"),
    i = Number(v);
  if (tabs.includes(op)) {
    menu.linked = false;
    if (op === "Decks") studio.open();
    menu.lastList = 0;
    menu.historyScroll = 0;
    if (op === "Fight") studio.fight = data.equipped;
    return go(op);
  }
  if (progressAction(op,i,equipped())) return pop("Progress");
  if(op==="combos")return libraryTool(menu.page);
  if(op==="sandbox")return void sandboxTool(()=>go("Practice"));
  if (menu.page === "Decks") return studio.handle(id);
  switch (op) {
    case "buildBoss": studio.open();go("Decks");return studio.handle(id);
    case "report":
      return openReport(menu.settingsBack ? "match" : "menu");
    case "online":
      return menu.hooks.online(decks().filter(d=>!problem(d)),data.equipped);
    case "ranked":
      if (rankedEnabled) openRanked(()=>menu.hooks.online(decks().filter(d=>!problem(d)),data.equipped,true));
      return;
    case "quick":
      return requestMatch(vs(equipped()));
    case "favoriteCard":
      toggleFavorite(i);
      return paint();
    case "analysisRun":
      menu.historyIndex=i;
      return pop("Match report");
    case "editPlayed":
      menu.modal="";
      studio.copyRecommendation(data.history[menu.historyIndex].setup.lists[0]);
      return go("Decks");
    case "jumpBattle":
      menu.modal="";
      menu.historyScroll=root.querySelector(".history")?.scrollTop || 0;
      menu.returnFromReplay=menu.page;
      root.className="";
      return menu.hooks.replay(data.history[menu.historyIndex],false,i);
    case "editResult": {
      const id = menu.result!.setup.lists[0].id;
      if (!decks().some((x) => x.id === id))
        return issue(
          Error(
            "The original deck was deleted. Open Decks to create another list.",
          ),
        );
      studio.open(false, id);
      go("Decks");
      return studio.handle("edit:" + id);
    }
    case "Campaign":
    case "Challenges":
      return go(op);
    case "reward":
      chooseReward(i);
      applyRewards();
      return paint();
    case "scenario":
      root.className = "";
      return menu.hooks.challenge(i);
    case "campaign": {
      const st = campaignStage(i);
      if (!st) return;
      const x = roster.find((r) => r.anchor === st.anchor)!;
      const difficulty = Math.max(x.difficulty, i >= 7 ? 2 : 0);
      return requestMatch({
        ...beginRun(
          equipped(),
          st.deck ?? x.deck,
          Math.min(2, difficulty),
          seed(),
          data.profile,
        ),
        anchor: st.anchor,
        difficulty,
        campaign: i,
      });
    }
    case "importReplay":
      return root.querySelector<HTMLInputElement>("#replayFile")?.click();
    case "video":
      void downloadReplay(data.history[i]);
      return;
    case "exportReplay":
      menu.historyIndex = i;
      return pop("Export private replay?");
    case "download": {
      const a = document.createElement("a");
      a.download = "VanOnline-replay.json";
      a.href = URL.createObjectURL(
        new Blob([exportReplay(data.history[menu.historyIndex])], {
          type: "application/json",
        }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return pop("");
    }
    case "returnEditor":
      return go("Decks");
    case "cancel":
      return pop("");
    case "back":
      return back();
    case "History":
      menu.historyScroll = 0;
      return go("History");
    case "record":
      menu.recordMode = recordModes.find((mode) => mode === v) ?? "All";
      return paint();
    case "profile":
      menu.selectedArt = data.profile.art;
      return pop("Profile");
    case "art":
      menu.selectedArt = i;
      root
        .querySelectorAll('[data-ui^="art:"]')
        .forEach((el) => {
          const active = el.getAttribute("data-ui") === id;
          el.classList.toggle("current", active);
          el.setAttribute("aria-pressed", String(active));
        });
      return;
    case "profileSave": {
      const input = root.querySelector<HTMLInputElement>("#name")!;
      const name = input.value.trim();
      if (!validPlayerName(name)) {
        root.querySelector("#profileError")!.textContent = "Use 1–24 characters. Leave out <, > and &.";
        input.focus();
        return;
      }
      const previous = data.profile;
      data.profile = { name, art: menu.selectedArt };
      if (!save()) {
        data.profile = previous;
        return;
      }
      return pop("");
    }
    case "mute":
      data.prefs.mute = !data.prefs.mute;
      break;
    case "defaults":
      data.prefs = { ...defaults };
      motionPrefs();
      break;
    case "toggle": {
      const k = v as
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
        | "confirm";
      data.prefs[k] = !data.prefs[k];
      motionPrefs();
      break;
    }
    case "Learn":
      menu.fromLearn = menu.page;
      return go("Learn");
    case "Practice":
      return go("Practice");
    case "pick":
      if (menu.page === "Learn") menu.lesson = i;
      else menu.drill = i;
      return paint();
    case "train":
      if (menu.page === "Practice" && menu.drill === 3) {
        menu.filters = { ...libraryFilters };
        return handle("Cards");
      }
      return training(
        menu.page === "Learn" ? menu.lesson : [0, 2, 3][menu.drill],
        menu.page === "Learn",
      );
    case "fullArt":
    case "closeArt":
      menu.fullArt = op === "fullArt";
      paint();
      root
        .querySelector<HTMLElement>(
          menu.fullArt ? '[data-ui="closeArt"]' : '[data-ui="fullArt"]',
        )
        ?.focus();
      return;
    case "try":
      if (!info({ key: menu.cursor })?.playable) return;
      return training(-1, false, menu.cursor);
    case "format":
      return pop(rules.version);
    case "setup":
      return go("Setup");
    case "ai":
      menu.selection = i;
      return paint();
    case "change":
      menu.linked = false;
      studio.open(true);
      return go("Decks");
    case "resume":
      if (data.active) launch(data.active);
      return;
    case "start":
      menu.replacing = undefined;
      if (data.active) return pop("Replace saved match?");
      return handle("replace");
    case "replace": {
      if (menu.replacing) {
        const r = menu.replacing;
        menu.replacing = undefined;
        return kickoff(r);
      }
      const a = defaultDeck(),
        b = rival().deck;
      if (problem(a) || problem(b)) throw Error(problem(a) || problem(b));
      return kickoff(vs(a));
    }
    case "skipIntro":
      if (menu.page === "Versus" && menu.pending) launch(menu.pending);
      return;
    case "again":
      if (menu.result)
        return requestMatch({
          anchor: menu.result.anchor,
          aiProfile:menu.result.aiProfile, difficulty: menu.result.difficulty,
          campaign: menu.result.campaign,
          ...beginRun(
            menu.result.setup.lists[0],
            menu.result.setup.lists[1],
            menu.result.level,
            seed(),
            data.profile,
          ),
        });
      return;
    case "linked":
      menu.linked = true;
      studio.open(false, v);
      return go("Decks");
    case "returnClass":
      if(menu.classificationBack){({filters: menu.filters,advanced: menu.advanced,cursor: menu.cursor,lastList: menu.lastList}=menu.classificationBack);menu.classificationBack=undefined;return go("Detail");}return;
    case "class0":case "class1":case "class2":{
      menu.classificationBack={filters:{...menu.filters},advanced:[...menu.advanced],lastList: menu.lastList,cursor: menu.cursor};
      const field=(["race","clan","nation"] as const)[Number(op.slice(-1))];
      menu.filters={...libraryFilters,search:field+':"'+info(sample(i))[field]+'"'};
      menu.advanced=[];menu.lastList=0;return go("Cards");
    }
    case "unfilter":menu.filters.search=withoutClause(menu.filters.search,i);menu.lastList=0;return paint();
    case "reset":
      menu.advanced = [];
      menu.filters = { ...libraryFilters };
      menu.lastList = 0;
      return paint();
    case "inspect":
    case "card":
      menu.cursor = i;
      menu.lastList = root.querySelector(".library")?.scrollTop ?? menu.lastList;
      return go("Detail");
    case "next":
    case "prev": {
      const ids = filterAdvanced(findInLibrary(menu.filters), menu.advanced);
      const next = ids[ids.indexOf(menu.cursor) + (op === "next" ? 1 : -1)];
      if (next === undefined) return;
      menu.cursor = next;
      return paint();
    }
    case "erase":
      menu.historyIndex = i;
      return pop("Delete replay?");
    case "removeReplay":
      data.history.splice(menu.historyIndex, 1);
      menu.modal = "";
      break;
    case "review":
    case "watch":
      menu.historyScroll = root.querySelector(".history")?.scrollTop || 0;
      menu.returnFromReplay = menu.page;
      root.className = "";
      menu.hooks.replay(data.history[i], op === "review");
      return;
    default:
      return;
  }
  save();
  paint();
}
