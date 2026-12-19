import { type State, actor } from "../game";
import { forcedRun, recap } from "./commit";
import { root, data } from "../hub";
import { silenceScene, cueSound } from "../menu/audio";
import { ui } from "./state";
import { automaticCheck } from "../match";
import { presentation } from "./markup";
import { inReplayVideo } from "../replay-video";
import { preparePresentation, playSteps } from "../presentation";
import { tile } from "../visuals";
import { drawBoard } from "./draw-board";
import { clearFx } from "../fx/attack";

export function render(s: State, previous?: State, flipped = false, undo = false) {
  if(undo) forcedRun.reset();
  silenceScene();
  // The server can collect damage while this client is still showing the
  // strike or turning the sixth card. Queue only the terminal paint. A
  // playable decision, reconnect or inspection always supersedes it.
  if (ui.online && !undo && !document.hidden && !ui.options && !ui.zone &&
      previous?.phase === "damage" && previous.check &&
      s.phase === "over" && s.players[actor(previous)].damage.length >= 6 &&
      (ui.waitingCheck || root.querySelector(".moving .reveal.flipping"))) {
    const finalRows = ui.burst;
    ui.burst = [];
    ui.waitingResult = { check: previous, show: () => {
      ui.burst = finalRows;
      render(s, previous);
    }};
    return;
  }
  if (ui.waitingResult?.check !== s) ui.waitingResult = undefined;
  // One automatic reveal can arrive before the hit has finished playing.
  // Hold only its paint. The online client and clock have already advanced.
  if (
    ui.online &&
    previous &&
    !undo &&
    flipped &&
    s.check &&
    ui.cancelScene &&
    !ui.waitingCheck &&
    ui.sceneFrame?.outcome &&
    !ui.options &&
    !ui.zone &&
    (actor(s) !== 0 || automaticCheck(s))
  ) {
    const revealRows = ui.burst;
    ui.waitingCheck = () => {
      ui.burst = revealRows;
      render(s, previous, flipped);
    };
    return;
  }
  ui.waitingCheck = undefined;
  const interrupted = ui.sceneFrame;
  if (ui.cancelScene) clearFx();
  ui.cancelScene?.(false);
  ui.cancelScene = ui.sceneFrame = undefined;
  const version = ++ui.drawVersion;
  clearTimeout(ui.timer);
  const arena = root.querySelector<HTMLElement>(".arena");
  const frame = ui.burst.find((e) => e.combat)?.combat;
  const mode=presentation();
  const reduced=mode==="Reduced Motion";
  const playbackOptions={mode,skipped:()=>{clearFx();ui.ignoreClick=performance.now()+260},offline:!ui.online && !inReplayVideo,manual:data.prefs.stepEffects && !inReplayVideo,sound:cueSound,silence:silenceScene};
  if (
    previous &&
    arena?.querySelector(".middle") &&
    !undo &&
    !ui.guardDraft &&
    !ui.options &&
    !ui.zone &&
    !ui.preview &&
    !document.hidden
  ) {
    const speed = ui.playback ? ui.rate : data.prefs.speed;
    const plan = preparePresentation(
      arena,
      previous,
      s,
      ui.burst,
      speed,
      reduced,
      tile,
      mode,
    );
    if (plan.steps.length) {
      const { played } = plan;
      const arriving = plan.steps.some(step => step.kind === "ride" || step.kind === "call");
      const decision =
        ui.online && s.phase !== "over" && !actor(s) && !automaticCheck(s);
      // A placement decision belongs to the new board. Keep it out of the DOM
      // until the card lands, and keep the live response window short.
      if (decision && arriving && s.steps.length)
        {
          const total = plan.steps.reduce((n, step)=>n+step.ms,0);
          for (const step of plan.steps) step.ms *= Math.min(1, 680 / total);
        }
      if (
        decision &&
        !arriving &&
        !plan.steps.some(step=>step.kind==="sacrifice") &&
        (s.steps.length || s.check || (frame && !frame.outcome))
      ) {
        drawBoard(s, previous, flipped, undo);
        recap(frame ?? interrupted);
        return;
      }
      ui.burst = ui.burst.filter(
        (e) =>
          !(
            (played.battle && e.combat) ||
            (played.cost && e.kind === "cost") ||
            (played.status && e.kind==="status" && e.slot!==undefined) ||
            (played.power && e.kind === "power")
          ),
      );
      ui.sceneFrame = frame;
      const finish = () => {
        if (version !== ui.drawVersion) return;
        ui.cancelScene = ui.sceneFrame = undefined;
        if (ui.waitingCheck) {
          const resume = ui.waitingCheck;
          ui.waitingCheck = undefined;
          resume();
        } else if (ui.game === s || ui.waitingResult?.check === s)
          drawBoard(s, previous, flipped, undo, played);
      };
      if (decision && !(arriving && s.steps.length)) {
        // The attacker's next battle controls are live beneath a disposable,
        // inert copy of the previous exchange. Any input dismisses the copy.
        let land: (() => void) | undefined;
        drawBoard(s, previous, flipped, undo, played, (fn) => {
          land = fn;
        });
        arena.classList.add("liveScene");
        arena.inert = true;
        root.append(arena);
        ui.liveLayer = true;
        const clear = (draw = true) => {
          arena.remove();
          ui.liveLayer = false;
          ui.cancelScene = ui.sceneFrame = undefined;
          if (draw && ui.game === s && version === ui.drawVersion) land?.();
        };
        const stop = playSteps(arena, plan.steps, clear,playbackOptions);
        ui.cancelScene = (draw) => {
          clearFx();
          stop(false);
          clear(draw);
        };
        return;
      }
      const stopScene = playSteps(arena, plan.steps, finish,playbackOptions);
      ui.cancelScene = (draw) => {
        clearFx();
        stopScene(draw);
      };
      return;
    }
  }
  drawBoard(s, previous, flipped, undo);
  if (interrupted && !undo && ui.online) recap(interrupted);
}
