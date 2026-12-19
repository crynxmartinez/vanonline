import { type Combat, verdict } from "../battle-scene";
import { root, data, save } from "../hub";
import { presentation, redraw } from "./markup";
import { type State, type Move, actor, apply } from "../game";
import { preparePayment } from "../payment";
import { ui } from "./state";
import { caution } from "./notices";
import { storeSession, resetUI, keepTime } from "./lifecycle";
import { warning, completed } from "../lessons";
import { GuardDraft, AutomaticRun, automaticCheck } from "../match";
import { record, finish } from "../records";
import { recordCampaignWin } from "../campaign";
import { challenges, challengeAI } from "../challenges";
import { policy } from "../ai";
import { journal, receipt } from "./online";
import { render } from "./render";

export function recap(frame?:Combat){
  const arena=root.querySelector(".arena");
  if(!arena||!frame?.outcome)return;
  arena.querySelector(".beatRecap")?.remove();
  const el=document.createElement("div");
  el.className="beatRecap";
  el.setAttribute("role","status");
  el.textContent=verdict(frame,presentation())[0]+" · "+frame.attack+"K vs "+frame.defense+"K";
  arena.append(el);
  window.setTimeout(()=>el.remove(),1500);
}
export function commit(
  s: State,
  m: Move,
  confirmed = false,
  batch?: ReturnType<typeof preparePayment>,
) {
  if (s !== ui.game || ui.playback || ui.options || ui.train?.done || ui.online?.busy) return;
  if (!confirmed && !ui.train && !actor(s) && caution(s, m)) {
    ui.pendingMove = m;
    storeSession();
    render(s);
    return;
  }
  if (ui.train) {
    ui.train.tip = warning(ui.train, s, m);
    if (ui.train.tip) {
      resetUI();
      render(s);
      return;
    }
  }
  resetUI();
  const visualBase=ui.guardDraft?.base??s;
  if (
    s.phase === "guard" &&
    !s.steps.length &&
    actor(s) === 0 &&
    m.kind !== "pass"
  ) {
    ui.guardDraft ??= new GuardDraft(s);
    ui.game = ui.guardDraft.add(m);
  } else {
    if (ui.online) {
      ui.online.submit(batch ? batch.events.map(e=>e.move) : [...(ui.guardDraft?.entries ?? []), m]);
      return;
    }
    const next = batch?.state ?? apply(s, m);
    ui.burst=[];
    if(ui.guardDraft){
      let current=ui.guardDraft.base;
      for(const guard of ui.guardDraft.entries){
        const updated=apply(current,guard);
        ui.burst.push(...journal.commit(current,updated,guard));
        current=updated;
      }
    }
    if(batch) batch.events.forEach((e,i)=>ui.burst.push(...journal.commit(e.state,batch.events[i+1]?.state??next,e.move)));
    else ui.burst.push(...journal.commit(s,next,m));
    if (ui.train?.guided) ui.lessonMoves.push(...(ui.guardDraft?.entries || []), m);
    if (ui.run) {
      for (const guard of ui.guardDraft?.entries || []) record(ui.run, s, guard);
      if (batch) for (const e of batch.events) record(ui.run, e.state, e.move);
      else record(ui.run, s, m);
    }
    ui.game = next;
    ui.guardDraft = undefined;
    if (m.kind === "redraw") redraw.clear();
  }
  if (ui.run && ui.game.phase === "over") {
    keepTime();
    finish(data, ui.run, ui.game);
    if (ui.run.campaign !== undefined && ui.game.winner === 0)
      recordCampaignWin(ui.run.campaign);
    save();
    return render(ui.game, s);
  }
  if (ui.train && completed(ui.train, ui.game, m)) {
    ui.train.done = true;
    if (ui.train.guided) {
      data.lessons[ui.train.index] = 3;
      if (data.checkpoints) delete data.checkpoints[ui.train.index];
      save();
    }
  }
  storeSession();
  render(ui.game, ui.guardDraft?s:visualBase, m.kind === "reveal");
}
export const forcedRun = new AutomaticRun();
export function pending(s: State, presented=false) {
  if (ui.online) return;
  if (
    ui.game !== s ||
    ui.options ||
    ui.playback ||
    ui.train?.done ||
    root.classList.contains("menuRoot")
  )
    return;
  if (
    ui.showHint ||
    (ui.challenge !== undefined && challenges[ui.challenge].evaluate(s) !== "play")
  )
    return;
  const automatic = automaticCheck(s);
  if (!automatic) forcedRun.reset();
  if (
    s.phase === "over" ||
    (!automatic && actor(s) !== 1) ||
    ui.zone ||
    ui.inspectingPower ||
    ui.preview ||
    ui.choices.length
  )
    return;
  clearTimeout(ui.timer);
  ui.timer = window.setTimeout(
    () => {
      if (
        ui.game !== s ||
        ui.options ||
        ui.zone ||
        ui.inspectingPower ||
        ui.preview ||
        ui.playback
      )
        return;
      if (automatic && (!forcedRun.accept(s,automatic) || automaticCheck(s)?.kind!==automatic.kind)) {
        receipt();
        return;
      }
      commit(
        s,
        automatic ??
          (ui.challenge !== undefined
            ? challengeAI(ui.challenge, s)
            : policy(s, ui.run?.difficulty ?? ui.run?.level ?? 1, ui.run?.anchor, ui.run?.aiProfile)),
      );
    },
    (presented && !s.check && !s.steps.length ? 100 : s.check
      ? s.secondary
        ? 850
        : 1500
      : s.phase === "redraw"
        ? 1150
        : s.phase === "guard"
          ? 650
          : s.phase === "battle" && s.battles?.at(-1)?.turn === s.turn
            ? 1000
            : 470) / data.prefs.speed,
  );
}
