// Keep the original module evaluation order: imported stylesheets cascade in this order.
import "./cards";
import "./skill-ui";
import "./review";
import "./challenges";
import "./campaign";
import "./timing";
import "./guard-help";
import "./battle";
import "./payment";
import "./picker";
import "./abilities";
import "./events";
import "./replay-download";
import "./replay-video";
import "./presentation";
import "./persona-feedback";
import "./cinema";
import "./expansion-power";
import "./battle-scene";
import "./interaction";
import "./interaction.css";
import "./online";
import "./style.css";
import "./legacy.css";
import "./motion.css";
import "./combat.css";
import "./combat-ui";
import "./approved";
import "./review-effects";
import "./inspection";
import "./card-motion";
import "./skill-motion";
import "./game";
import "./ai";
import "./deck-version";
import "./player";
import "./hub";
import "./improvements.css";
import "./celestial.css";
import "./visuals";
import "./records";
import "./lessons";
import "./zones";
import "./match";
import { ui } from "./battlefield/state";
import { connectRecorder } from "./replay-download";
import { inReplayVideo } from "./replay-video";
import { bindDrags } from "./interaction";
import "./interaction.css";
import "./style.css";
import "./legacy.css";
import "./motion.css";
import "./combat.css";
import { actor, other } from "./game";
import { mount, root, data } from "./hub";
import "./improvements.css";
import "./celestial.css";
import { publicLogCards } from "./battlefield/drawers";
import { resetMatch, launch, trainAt, storeSession, challengeAt } from "./battlefield/lifecycle";
import { replay, seek } from "./battlefield/replay";
import { findMatch } from "./battlefield/online";
import { interact } from "./battlefield/interact";
import { inspect } from "./battlefield/selection";
import { render } from "./battlefield/render";
root.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  if (
    !ui.game ||
    ui.picker?.state !== ui.game ||
    !["choiceSearch", "choiceGrade"].includes(input.id)
  )
    return;
  if (input.id === "choiceSearch") ui.picker.search = input.value;
  else ui.picker.grade = input.value;
  ui.picker.scroll = 0;
  const template = document.createElement("template");
  template.innerHTML = ui.picker.html();
  for (const selector of [".pickGrid", ".pickBottom"]) {
    root
      .querySelector(selector)!
      .replaceWith(template.content.querySelector(selector)!);
  }
});
root.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    "[data-action]",
  );
  if (!button) return;
  const { action: id, owner } = button.dataset;
  if (id) {
    if (event.detail>1 && ui.game === ui.committedBoard && performance.now()<ui.commitUntil &&
      !/^(options|zone|inspectMode|buff|power|close)/.test(id)) return;
    const previous = ui.game;
    interact(id, owner === "1" ? 1 : owner === "0" ? 0 : undefined);
    if (ui.game && previous !== ui.game) {
      ui.committedBoard=ui.game;
      ui.commitUntil=performance.now()+310;
    }
    if (ui.run && ui.game === previous && !ui.options && actor(ui.game!) === 0)
      storeSession();
  }
});
window.addEventListener("keydown", (e) => {
  if (root.classList.contains("menuRoot")) return;
  if (e.key.toLowerCase()==="i" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat &&
      !ui.cancelScene && !root.hasAttribute("aria-busy") && root.querySelector(".readMode")) {
    const key = (e.target as HTMLElement)?.dataset?.action;
    if (key && /^(unit|hand):/.test(key)) {
      ui.inspectMode = true;
      ui.playing = false;
      interact(key);
    } else interact("inspectMode");
    e.preventDefault();
    return;
  }
  if (e.repeat && ["Enter", " ", "Escape"].includes(e.key)) {
    e.preventDefault();
    return;
  }
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopImmediatePropagation();
    interact("close");
    if (ui.run && !ui.options) storeSession();
  }
  if (
    e.target instanceof Element &&
    e.target.matches('.zoneTabs [role="tab"]')
  ) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      interact("owner:" + other(ui.zoneOwner));
    }
  }
});
root.addEventListener("change", (e) => {
  const el = e.target as HTMLInputElement;
  if (ui.playback && el.id === "scrub") {
    ui.playing = false;
    seek(+el.value);
  }
});
window.addEventListener("pagehide", storeSession);
window.addEventListener("keydown", (e) => {
  if (
    e.repeat ||
    !ui.game ||
    ui.options ||
    root.classList.contains("menuRoot") ||
    e.target !== document.body ||
    ![" ", "Enter"].includes(e.key)
  )
    return;
  const focus = root.querySelector<HTMLButtonElement>(
    ".dialog .primary,.mini.confirm,.advance",
  );
  if (focus && !focus.closest("[inert]")) {
    e.preventDefault();
    focus.focus();
  }
});
bindDrags(root,()=>ui.game&&!ui.cancelScene&&!ui.options&&!ui.playback&&!ui.zone&&!ui.preview&&!ui.discard&&!ui.phantom&&!ui.skillDraft&&!ui.strideDraft&&!ui.game.steps.length&&!actor(ui.game)&&!root.querySelector(".shade")?ui.game:undefined,
 key=>{if(key.startsWith("hand:"))ui.selected="";interact(key);},()=>{ui.ignoreClick=performance.now()+180;});
root.addEventListener("pointerdown",()=>{
  if(ui.liveLayer)ui.cancelScene?.();
},true);
root.addEventListener("pointerdown", (e) => {
  clearTimeout(ui.hold);
  const s = ui.game,
    key = (e.target as Element).closest<HTMLElement>("[data-action]")?.dataset
      .action;
  if (
    !s ||
    !key ||
    !/^(unit|hand|peek|gallery):/.test(key) ||
    ui.options ||
    ui.cancelScene || root.hasAttribute("aria-busy")
  )
    return;
  const card = key.startsWith("peek:")
    ? publicLogCards(s).find((c) => c.id === key.split(":").slice(2).join(":"))
    : key.startsWith("gallery:")
      ? ui.picker?.rows[Number(key.split(":")[1])]?.card
      : inspect(s, key);
  if (card)
    ui.hold = window.setTimeout(() => {
      if (ui.game !== s) return;
      ui.playing = false;
      ui.inspectMode = false;
      ui.inspectReturn = key;
      ui.preview = card;
      ui.ignoreClick = performance.now() + 600;
      render(s);
    }, 460);
});
for (const type of ["pointerup", "pointercancel", "pointermove", "scroll"])
  root.addEventListener(type, () => clearTimeout(ui.hold), true);
root.addEventListener("contextmenu", (e) => {
  if (ui.preview) e.preventDefault();
});
root.addEventListener(
  "click",
  (e) => {
    if (
      performance.now() < ui.ignoreClick &&
      !(e.target as Element).closest(".dialog")
    ) {
      ui.ignoreClick = 0;
      e.stopImmediatePropagation();
    }
  },
  true,
);
root.addEventListener(
  "error",
  (e) => {
    const img = e.target;
    if (
      !(img instanceof HTMLImageElement) ||
      !img.classList.contains("artLayer")
    )
      return;
    const geo = document.createElement("i");
    geo.className = "geo g2";
    geo.setAttribute("aria-label", "Art unavailable");
    img.replaceWith(geo);
  },
  true,
);
if (inReplayVideo) {
  // This document has its own game, clock and playback cursor. Never mount the menu or persist it.
  connectRecorder(async (stream, recording, speed, signal, progress) => {
    const { encodeReplay } = await import("./replay-encode");
    data.prefs.mute = true;
    try {
      return await encodeReplay(stream, {
        prepare: () => replay(recording),
        play: finished => {
          ui.recordingFinished = finished;
          ui.playing = true;
          ui.rate = speed;
          seek(0);
        },
        progress: () => recording.events.length ? ui.frame / recording.events.length : 1,
      }, signal, progress);
    } finally {
      ui.recordingFinished = undefined;
      resetMatch();
    }
  });
} else {
  mount({ launch, replay, online:findMatch, training: trainAt, challenge: challengeAt });
}
