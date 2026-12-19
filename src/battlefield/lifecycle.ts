import { ui } from "./state";
import { dismissMatchSettings, data, save, endScreen, exitBoard } from "../hub";
import { silenceScene } from "../menu/audio";
import { seed } from "../menu/layout";
import { redraw } from "./markup";
import { type Run, opponents, recover, finish } from "../records";
import { names, legal, apply, type State, actor, type SkillMove, type Move } from "../game";
import { escapeText as esc } from "../visuals";
import { applyRewards } from "../campaign";
import { position } from "../lessons";
import { GuardDraft, StrideDraft, SkillDraft } from "../match";
import { restorePayment } from "../payment";
import { challenges } from "../challenges";
import { forcedRun } from "./commit";
import { journal } from "./online";
import { render } from "./render";
import { beginDiscard } from "./selection";

export function resetUI() {
  ui.inspectMode = false;
  ui.inspectReturn = "";
  ui.assisting = false;
  ui.reviewOpen = false;
  ui.pendingMove = undefined;
  ui.paymentIds = [];
  ui.picker = undefined;
  ui.inspectingPower = undefined;
  ui.pendingAttack = undefined;
  ui.triggerMode = undefined;
  ui.strideDraft = undefined;
  clearTimeout(ui.timer);
  ui.zone = "";
  ui.selected = "";
  ui.preview = undefined;
  ui.choices = [];
  ui.skillMenu = [];
  ui.skillDraft = undefined;
  ui.phantom = undefined;
  ui.discard = undefined;
}
export function resetMatch() {
  forcedRun.reset();
  silenceScene();
  ui.waitingCheck=undefined;
  ui.waitingResult=undefined;
  ui.cancelScene?.(false);
  ui.cancelScene=ui.sceneFrame=undefined;
  ui.matchKey="";
  ui.drawVersion++;
  if(ui.inSettings)dismissMatchSettings();
  ui.inSettings=false;
  journal.reset();ui.burst=[];ui.turnOnly=false;ui.lastSequence=0;ui.staleDraft=false;
  ui.challenge = undefined;
  ui.showHint = false;
  ui.branch = undefined;
  ui.replayPoints.clear();
  resetUI();
  redraw.clear();
  ui.guardDraft = undefined;
  ui.options = ui.confirmLeave = ui.playing = false;
  ui.tick = 0;
  ui.run = ui.playback = ui.train = ui.game = undefined;
}
export function identity(r?: Run) {
  names[0] = r ? esc(r.profile.name) : esc(data.profile.name);
  names[1] = r ? opponents[r.level].name : "Rin";
}
export function launch(r: Run, fork?: { source: Run; frame: number }) {
  applyRewards(r.setup.lists[0].id);
  identity(r);
  const restored = recover(r);
  resetMatch();
  ui.run = r;
  ui.branch = fork;
  if (!r.test) {
    data.active = r;
    save();
  }
  ui.game = restored.state;
  ui.guardDraft = restored.draft;
  for (const id of r.redraw) redraw.add(id);
  if (r.selection) {
    restoreSelection(ui.game, r.selection);
    const m = r.selection.confirmMove;
    if (m && legal(ui.game).some((x) => JSON.stringify(m) === JSON.stringify(x)))
      ui.pendingMove = m;
  }
  ui.tick = Date.now();
  render(ui.game);
}
export function trainAt(index: number, guided: boolean, card = 0, value?: number) {
  resetMatch();
  ui.folded = false;
  identity();
  const progress =
    guided && value === undefined && data.lessons[index] < 3
      ? data.checkpoints?.[index]
      : undefined;
  ui.train = {
    index,
    guided,
    card,
    seed: progress?.seed ?? value ?? seed(),
    done: false,
    tip: "",
  };
  ui.lessonMoves = progress?.moves.slice() ?? [];
  ui.game = ui.lessonMoves.reduce(apply, position(ui.train));
  if (progress) {
    if (progress.guards.length) {
      ui.guardDraft = new GuardDraft(ui.game);
      for (const guard of progress.guards) ui.game = ui.guardDraft.add(guard);
    }
    ui.selected = progress.selected;
    for (const id of progress.marks) redraw.add(id);
    if (progress.target)
      ui.choices = legal(ui.game).filter(
        (m) => m.kind === "strike" && m.from === 1 && m.to === 1,
      );
  }
  render(ui.game);
}
// Re-create pickers only from legal options at the restored decision.
export function restoreSelection(s: State, saved: NonNullable<Run["selection"]>) {
  if (actor(s) !== 0) return;
  const moves = legal(s);
  ui.paymentIds = restorePayment(s, saved.paymentIds);
  ui.selected = saved.card;
  ui.triggerMode = saved.trigger;
  if (saved.stride && s.phase === "stride") {
    ui.strideDraft = new StrideDraft(moves);
    for (const id of saved.stride) ui.strideDraft.toggle(id);
  }
  const cost = saved.cost;
  if (cost) {
    const valid = moves.filter(
      (m) =>
        (m.kind === "ride" && cost.kind === "ride") ||
        (m.kind === "sentinel" &&
          cost.kind === "sentinel" &&
          m.id === cost.id) ||
        (m.kind === "skill" &&
          cost.kind === "skill" &&
          m.effect === "cycle" &&
          cost.effect === "cycle" &&
          m.slot === cost.slot),
    );
    beginDiscard(s, valid);
    if (saved.discard) ui.discard?.draft.toggle(saved.discard);
  }
  const effect = saved.effect;
  if (effect?.kind === "skill") {
    const valid = moves.filter(
      (m): m is SkillMove =>
        m.kind === "skill" &&
        m.effect === effect.effect &&
        m.slot === effect.slot &&
        (m.slot >= 0 || m.target === effect.target),
    );
    if (valid.length) {
      ui.skillDraft = new SkillDraft(valid);
      if (saved.target !== undefined && valid.some((m) => m.target === saved.target))
        ui.skillDraft.target = saved.target;
      for (const i of saved.paid || []) ui.skillDraft.togglePayment(i);
    }
  }
  if (saved.attacker !== undefined) {
    ui.choices = moves.filter(
      (m) =>
        m.kind === "strike" && m.from === saved.attacker && m.to === saved.defender,
    );
    ui.pendingAttack = ui.choices.find(
      (m): m is Extract<Move, { kind: "strike" }> =>
        m.kind === "strike" && m.boost === saved.confirmedBoost,
    );
  }
}
export function keepTime() {
  if (ui.run && ui.tick) {
    const now = Date.now();
    ui.run.elapsed += Math.max(0, now - ui.tick);
    ui.tick = now;
  }
}
export function storeSession() {
  if (!ui.run) return;
  keepTime();
  ui.run.guards = ui.guardDraft?.entries.slice() || [];
  ui.run.redraw = [...redraw];
  const a = ui.choices[0]?.kind === "strike" ? ui.choices[0] : undefined;
  ui.run.selection = {
    card: ui.selected,
    confirmMove: ui.pendingMove,
    paymentIds: ui.paymentIds.length ? ui.paymentIds : undefined,
    discard: ui.discard?.draft.selected,
    cost: ui.discard?.cost,
    stride: ui.strideDraft ? [...ui.strideDraft.selected] : undefined,
    effect: ui.skillDraft?.moves[0],
    target: ui.skillDraft?.target,
    paid: ui.skillDraft?.paid,
    attacker: a?.from,
    defender: a?.to,
    confirmedBoost: ui.pendingAttack?.boost,
    trigger: ui.triggerMode,
  };
  save();
}
export function result(s: State) {
  if (!ui.run) return;
  const done = ui.run;
  if (!done.result) {
    keepTime();
    finish(data, done, s);
    save();
  }
  if (ui.branch) {
    render(s);
    return;
  }
  resetMatch();
  endScreen(done);
}
export function leave() {
  const destination = ui.train ? "practice" : ui.playback ? "replay" : "Home";
  resetMatch();
  exitBoard(destination);
}
export function challengeAt(index: number) {
  resetMatch();
  identity();
  ui.challenge = index;
  ui.game = challenges[index].setup();
  render(ui.game);
}
