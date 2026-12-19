import { type State } from "../../game";
import { ui } from "../state";
import { root, settingsOverlay, exitBoard, save, data } from "../../hub";
import { seed } from "../../menu/layout";
import { openOptions, seek } from "../replay";
import { result, resetMatch, storeSession, leave, resetUI, trainAt } from "../lifecycle";
import { downloadReplay } from "../../replay-download";
import { redraw } from "../markup";
import { commit } from "../commit";
import { render } from "../render";
import { inspect } from "../selection";

export function custom(key: string, s: State) {
  if (ui.online && s.phase === "over") {
    if (key === "onlineNext" || key === "onlineHome") ui.online.finish(key === "onlineNext" ? "next" : "home");
    return true;
  }
  if (key === "newest") {
    root.querySelector("aside")?.scrollTo(0, 0);
    return true;
  }
  if (key === "options") {
    openOptions(s);
    return true;
  }
  if (ui.options) {
    if (key === "preferences") {
      ui.inSettings=true;
      settingsOverlay(() => {
        ui.inSettings=false;
        root.className = "";
        if(ui.game)render(ui.game,undefined,false,true);
      });
      return true;
    }
    if (key === "quit") ui.confirmLeave = true;
    if (key === "cancelQuit") ui.confirmLeave = false;
    if (key === "forfeit" && ui.confirmLeave) {
      if (ui.online) { ui.online.quit(); return true; }
      result(s);
      return true;
    }
    if (key === "endTest" && ui.run?.test) {
      resetMatch();
      exitBoard("Decks");
      return true;
    }
    if (key === "saveExit" && ui.run) {
      storeSession();
      if (save()) {
        leave();
        return true;
      }
    }
    if (["close", "resumePlay", "readLog"].includes(key)) {
      if (ui.confirmLeave) ui.confirmLeave = false;
      else {
        ui.options = false;
        ui.tick = Date.now();
        ui.zone =
          key === "readLog"
            ? "Fight log"
            : ui.resumeZone === "Fight log"
              ? ""
              : ui.resumeZone;
      }
    }
    if (!ui.train || !["retry", "exitTraining"].includes(key)) {
      render(s);
      if(!ui.options&&!ui.zone)root.querySelector<HTMLButtonElement>(".matchGear")?.focus({preventScroll:true});
      return true;
    }
  }
  if (ui.playback) {
    if (key === "stopReplay" || (key === "close" && !ui.zone && !ui.preview)) leave();
    else if (key === "video") {
      ui.playing = false;
      render(s);
      downloadReplay(ui.playback, ui.rate);
    }
    else if (key === "speed") {
      ui.rate = ui.rate === 1 ? 2 : ui.rate === 2 ? 0.5 : 1;
      render(s);
    } else if (key === "player") {
      ui.playing = !ui.playing;
      seek(ui.frame === ui.playback.events.length ? 0 : ui.frame);
    } else if (key === "prevFrame" || key === "nextFrame") {
      ui.playing = false;
      seek(ui.frame + (key === "prevFrame" ? -1 : 1));
    } else if (key.startsWith("jump:")) {
      ui.playing = false;
      seek(Number(key.slice(5)));
    } else if (/^(zone:|owner:|peek:|close|rules)/.test(key)) {
      ui.playing = false;
      return false;
    } else if (key.startsWith("unit:") || key.startsWith("hand:")) {
      ui.playing = false;
      ui.preview = inspect(s, key);
      render(s);
    }
    return true;
  }
  if (ui.train) {
    if (key === "retryStep") {
      resetUI();
      ui.train.tip = "";
      if (ui.train.index === 3) {
        trainAt(ui.train.index, true, ui.train.card, ui.train.seed);
        return true;
      }
      if (ui.train.index === 0) redraw.clear();
      if (ui.train.index === 2 && s.phase === "battle" && data.lessons[2] > 0)
        ui.selected = "unit:0:1";
      render(s);
      return true;
    }
    if (key === "toggleCoach") {
      ui.folded = !ui.folded;
      render(s);
      return true;
    }
    if (key === "exitTraining" || key === "home") {
      leave();
      return true;
    }
    if (key === "retry" || key === "newExample" || key === "nextLesson") {
      trainAt(
        ui.train.index + (key === "nextLesson" ? 1 : 0),
        ui.train.guided,
        ui.train.card,
        key === "retry" ? ui.train.seed : seed(),
      );
      return true;
    }
    ui.train.tip = "";
    if (
      ui.train.index === 2 &&
      key.startsWith("unit:") &&
      !["unit:0:1", "unit:1:1"].includes(key)
    ) {
      ui.train.tip = "Use the center column. Boosters support directly ahead.";
      render(s);
      return true;
    }
  }
  if (key === "close" && ui.pendingAttack && !ui.zone && !ui.preview) {
    ui.pendingAttack = undefined;
    render(s);
    return true;
  }
  if (
    key === "close" &&
    !ui.zone &&
    !ui.selected &&
    !ui.preview &&
    !ui.choices.length &&
    !ui.discard &&
    !ui.phantom && !ui.paymentIds.length &&
    !ui.skillMenu.length &&
    !ui.skillDraft &&
    !ui.strideDraft &&
    !ui.triggerMode
  ) {
    openOptions(s);
    return true;
  }
  if (key === "strikeNow" && ui.pendingAttack) {
    commit(s, ui.pendingAttack);
    return true;
  }
  return false;
}
