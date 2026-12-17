import { skillUsageKey } from "./cards";
import {
  badge as mechanic,
  skillList,
  skillText,
  keywordGuide,
} from "./skill-ui";
import { branchAt, canTakeOver, moment } from "./review";
import { challengeAI, challenges } from "./challenges";
import { recordCampaignWin, saveStars, applyRewards } from "./campaign";
import { sourceOf } from "./timing";
import { suggestGuards } from "./guard-help";
import { compareBattle } from "./battle";
import { PhantomDraft, phantomAct, payment, preparePayment, restorePayment } from "./payment";
import { CardPicker, usesGallery } from "./picker";
import { stepTitle } from "./abilities";
import { Journal, publicEvents, type Row } from "./events";
import { connectRecorder, downloadReplay } from "./replay-download";
import { inReplayVideo, replayIndex } from "./replay-video";
import { mountGuards, mountPersona, playSteps, preparePresentation, type Played } from "./presentation";
import { damagePulse } from "./persona-feedback";
import {chooseMode,expanded,checkTiming,travelRate} from "./cinema";
import { unitCritical, unitLines } from "./battle";
import {restrained} from "./expansion-power";
const presentation=()=>chooseMode(data.prefs,matchMedia("(prefers-reduced-motion: reduce)").matches);
import { verdict, type Combat } from "./battle-scene";
import { bindDrags, sameDecision, highlights } from "./interaction";
import "./interaction.css";
import { matchmaking } from "./online";
import type { Deck } from "./workshop";

import "./style.css";
import "./legacy.css";
import "./motion.css";
import "./combat.css";
import {
  battleFocus,
  roleFor,
  roleTag,
  criticalBadge,
  comparison,
  score,
  unitDetail,
  battleDetail,
  resultDetail,
  showChanges,
  slotX,
  slotY,
} from "./combat-ui";
import { previewBattle, boostRestriction } from "./battle";
import { approvedLabel } from "./approved";
import { reviewLabel } from "./review-effects";
import { availability, forecast, resourceBranches, resourceCost } from "./inspection";
import { prepareMovement } from "./card-motion";
import { prepareSkillCues } from "./skill-motion";
import { info, number, serial, rules, skillsFor, type Card } from "./cards";
import {
  actor,
  apply,
  applyRecorded,
  legal,
  names,
  other,
  power,
  offense,
  defense,
  type State,
  type SkillMove,
  type Move,
  type Seat,
} from "./game";
import { policy } from "./ai";
import {versionOf} from "./deck-version";
import { recordOnlineResult } from "./player";
import {
  mount,
  root,
  data,
  save,
  seed,
  exitBoard,
  settingsOverlay,
  dismissMatchSettings,
  endScreen,
  sound,
  cueSound,silenceScene,
} from "./hub";
import "./improvements.css";
import {
  crest,
  sample,
  tile,
  short,
  portrait,
  face,
  escapeText as esc,
  unitIdentity,
} from "./visuals";
import {
  type Run,
  opponents,
  recover,
  reconstruct,
  record,
  clock,
  finish,
} from "./records";
import {
  completed,
  objectives,
  position,
  warning,
  type Training,
} from "./lessons";
import {
  isFieldZone,
  isSlide,
  zoneView,
  type FieldZone,
  type Slide,
} from "./zones";
import {
  automaticCheck, AutomaticRun,
  fieldChoice,
  guardLabel,
  handGuardLabel,
  guardianCards,
  GuardDraft,
  StrideDraft,
  DiscardDraft,
  SkillDraft,
  targetSide,
} from "./match";
import { interceptShield } from "./battle";
function shieldInPlay(s: State, c: Card) {
  if (s.attack?.shieldBonuses?.[c.id])
    return "+" + number(info(c).guard + s.attack.shieldBonuses[c.id]);
  return s.attack?.intercepts?.includes(c.id)
    ? "+" + number(interceptShield(s.players[other(s.active)], c))
    : guardLabel(c, s.attack?.perfectId);
}
let strideDraft: StrideDraft | undefined;
let guardDraft: GuardDraft | undefined;
let discard: { draft: DiscardDraft; title: string; cost: Move } | undefined;
let phantom: PhantomDraft | undefined;
let skillDraft: SkillDraft | undefined;
let skillMenu: SkillMove[] = [];
let game: State | undefined,
  timer = 0;
let zoneOwner: Seat = 0;
let previewScroll = 0, inspectMode = false, inspectReturn = "";
let zone = "",
  selected = "",
  preview: Card | undefined;
let choices: Move[] = [];
const redraw = new Set<string>();
const detail = (c: Card, guarding?: string) => {
  const d = {...info(c),skills:skillsFor(c,!game || !!game.players[0].roundTwo,!game || !!game.players[0].approvedSet,!game || !!game.players[0].personaSet,!game || !!game.players[0].supportSet,!game || !!game.players[0].chainSet)};
  const stats = guarding
    ? shieldBadge(guarding) + " shield"
    : `${number(d.power)} power` +
      (d.grade === 3 && !d.guard ? "" : ` · ${number(d.guard)} shield`);
  return `<div class="inspect">${tile(c, guarding ? "guard" : "full")}<div><small>${serial(c.key)} · G${d.grade}</small><h3>${d.name}</h3>${unitIdentity(d)}${d.playable ? `<p>${stats}</p><small>${rules.version} · ${d.era}${d.practice ? " · Local adaptation" : ""}</small>${skillList(d.skills)}${remaining(c)}` : `<p>${d.trigger || "Unit"} · Index only</p>`}</div></div>`;
};
const icon = (id: string) =>
  `<i class="icon" style="mask-image:url('./${id}.svg')"></i>`;
const shieldBadge = (value: string) =>
  `<b class="shieldBadge">${icon("shield")}${value}</b>`;
const pos = (x: number, y: number) => `left:${x / 21.6}%;top:${y / 10}%`;
const action = (
  id: string,
  copy: string,
  cls = "",
  style = "",
  aria = "",
  owner?: Seat,
) =>
  `<button class="${cls}" data-action="${id}" ${owner !== undefined ? 'data-owner="' + owner + '"' : ""} style="${style}" ${aria ? 'aria-label="' + aria + '"' : ""}>${copy}</button>`;
const pane = (title: string, body: string) =>
  `<div class="shade"><section class="dialog"><h2>${title}</h2>${body}</section></div>`;
const backButton = () => action("close", "Back", "quiet");

let triggerMode: Move["kind"] | undefined;
function visibleMoves(s: State) {
  const all = legal(s);
  if (!s.check || !triggerMode || !all.some((m) => m.kind === triggerMode))
    return all;
  return all.filter((m) => m.kind === triggerMode);
}
function stepTarget(s: State, moves: Move[], id: Seat, i: number) {
  const step = s.steps[0];
  if (step?.kind === "effect") {
    if (
      (["freeze", "enemy"].includes(step.mode) && id === 1) ||
      ([
        "stand",
        "retire",
        "material02",
        "circle",
        "dive",
        "bounce",
        "grant",
        "sacrifice",
      ].includes(step.mode) &&
        id === 0)
    )
      return moves.find((m) => m.kind === "pick" && m.value === i);
    return;
  }
  if (
    !step ||
    !["starter", "call", "material", "vortex", "inspire"].includes(step.kind)
  )
    return;
  if (id !== (step.kind === "vortex" ? 1 : 0)) return;
  return moves.find((m) => m.kind === "pick" && m.value === i);
}
// Retiring an Ally can open a rescue window. Review one pick at a time
// rather than submitting speculative targets beyond that decision.
function reviewFieldPick(s: State) {
  const step=s.steps[0];
  return step?.kind==="effect" && (step.remaining>1 || (step.identity?.initial ?? 0)>1)
    && ["retire","enemy","freeze","sacrifice"].includes(step.mode);
}
function paymentBadges(move: SkillMove) {
  const flip = move.payment.length ? mechanic("Flip", move.payment.length) : "";
  const vent =
    move.effect === "sweep" ? 8 : move.effect === "vortex" ? (move.payment.length === 2 ? 2 : 8) : move.soul?.length;
  return [flip, vent ? mechanic("Vent", vent) : ""].filter(Boolean).join(" + ");
}
function stepControls(s: State, moves: Move[]) {
  const step = s.steps[0];
  const ability = moves.find((m) => m.kind === "skill");
  if (step.kind === "priority")
    return promptBar("Choose a skill", "Resolve the first effect");
  if (step.kind === "effect") {
    const batch = !train && payment(s);
    if (batch && batch.flip)
      return promptBar(
        "Choose damage · " + paymentIds.length + "/" + batch.count,
        stepTitle(step) + " · " + resourceCost(s, "Flip " + batch.count).changes,
        "<div>" +
          (paymentIds.length ? action("clearCost","Back","mini") : moves.some((m) => m.kind === "skip")
            ? action("skip", "Decline", "mini")
            : "") +
          (batch.count === paymentIds.length
            ? action("payAll", "Confirm", "mini confirm")
            : "") +
          "</div>",
      );
    const forcedRetire = step.approved?.op === "forceRetire";
    const initial = forcedRetire ? step.remaining : Math.max(step.identity?.initial ?? 0, step.remaining);
    const staged = reviewFieldPick(s) && selected.startsWith("unit:");
    const progress = forcedRetire ? " · " + Math.min(step.remaining,moves.filter(m=>m.kind==="pick").length) + " left" : initial > 1 ? " · " + (initial - step.remaining + (staged?1:0)) + "/" + initial : "";
    const instructions: Record<string,string> = {
      flip: "Choose face-up damage", counter: "Choose face-down damage",
      discard: "Choose a card to discard", return: "Choose a hand card", handSoul: "Choose a card for Soul",
      circle: "Choose an Ally circle", handCall: "Choose a card to call",
      retire: "Choose an Ally", sacrifice: "Choose an Ally",
      freeze: "Choose an opposing Ally", enemy: "Choose an opposing Ally",
      stand: "Choose a unit to Stand", bounce: "Choose an Ally to return",
      grant: "Choose a highlighted unit",
    };
    const range = moves.some(m=>m.kind==="skip") && step.remaining>1;
    const group = range && ["enemy","freeze","retire"].includes(step.mode)
      ? "Choose up to " + step.remaining + (step.mode==="retire"?" Allies":" opposing Allies") : undefined;
    const hint =
      moves.length === 1 && moves[0].kind === "skip"
        ? "No eligible choice"
        : (group ?? instructions[step.mode] ?? "Choose a highlighted card") + progress;
    return promptBar(
      hint,
      esc(stepTitle(step)),
      staged ? "<div>" + action("clearTarget","Back","mini") + action("applyTarget","Confirm","mini confirm") + "</div>"
        : moves.some((m) => m.kind === "skip")
        ? action("skip", moves.length === 1 ? "Continue" : initial > step.remaining ? "Done" : "Decline", "mini")
        : "",
    );
  }

  const skip =
    step.kind === "starter"
      ? step.draw ? "Draw 1" : "Keep in Soul"
      : step.kind === "vortex"
        ? "Done"
        : "Decline";
  return promptBar(
    ability ? paymentBadges(ability) : "Tap a highlighted circle",
    stepTitle(step),
    "<div>" +
      (moves.some((m) => m.kind === "skip")
        ? action("skip", skip, "mini")
        : "") +
      (ability ? action("resolve", "Use skill", "mini confirm") : "") +
      "</div>",
  );
}
let picker: CardPicker | undefined;
function stepDialog(s: State) {
  const step = s.steps[0];
  if (!step || actor(s) || zone || preview) return "";
  if (usesGallery(step)) {
    if (picker?.state !== s) picker = new CardPicker(s);
    picker.batch = !train ? payment(s) : undefined;
    picker.staged = paymentIds;
    return picker.html();
  }
  if (step.kind === "effect") {
    const p = s.players[0];
    if (
      !["option", "peek", "draw", "essence", "mill02", "look"].includes(
        step.mode,
      )
    )
      return "";
    const choices = legal(s)
      .map((m) => {
        if (m.kind === "skip") return action("skip", "Decline", "quiet");
        if (m.kind !== "pick") return "";
        const i = m.value;
        const label =
          step.mode === "option"
            ? step.approved ? esc(approvedLabel(step,i,p)):reviewLabel(step, i, p)
            : step.mode === "peek"
              ? i
                ? "Bottom"
                : "Top"
              : step.mode === "essence"
                ? "Essence 1"
                : step.mode === "mill02"
                  ? "Send 2 to Drop"
                  : step.mode === "look"
                    ? "Look at " + i
                    : "Draw " + i;
        // The option text can omit the shared retirement cost. For the
        // chain payment selector both routes follow printed COST order.
        const branch = step.approved?.op === "chooseCost"
          ? info(step).skills.find(a => a.text.includes("COST") && a.text.includes("or COST"))
          : undefined;
        const cost = branch ? [...branch.text.matchAll(/COST \[([^\]]+)\]/gi)][i]?.[1] : undefined;
        const changes = step.mode === "option" ? resourceCost(s, cost ?? label.split(" · ")[0]).changes : "";
        return action("pick:" + i, label + (changes ? "<br><small>" + esc(changes) + "</small>" : ""), "quiet");
      })
      .join("");
    return pane(
      esc(stepTitle(step)),
      (step.mode === "peek" && p.deck.length
        ? detail(p.deck.at(-1)!)
        : step.sequence
          ? detail(step.sequence.card)
          : "") +
        '<div class="opening wrap">' +
        choices +
        "</div>",
    );
  }
  if (step.kind === "priority") {
    return (
      '<div class="shade orderTray"><section class="dialog"><h2>Resolve first · ' +
      step.options.length +
      "</h2><small>" +
      esc(step.timing ?? "On ride") +
      " · Choose order</small>" +
      step.options
        .map((opt, i) => {
          const c = sourceOf(s, opt);
          const cost = c
            ? info(c).skills.find(
                (a) =>
                  a.timing === "AUTO" &&
                  (opt.kind !== "sweep" || a.when.includes("hit")),
              )?.cost
            : "";
          return action(
            "pick:" + i,
            (c ? portrait(c, 0, "", "library") : "") +
              "<span>" +
              (c && !stepTitle(opt).includes(info(c).name)
                ? esc(short(c)) + " · "
                : "") +
              esc(stepTitle(opt)) +
              "<small>" +
              (opt.kind === "effect" && opt.optional ? "Optional · " : "") +
              (cost && cost !== "none" ? esc(cost) : "Free") +
              " · #" +
              (i + 1) +
              "</small></span>",
            "quiet",
          );
        })
        .join("") +
      "</section></div>"
    );
  }
  return "";
}

let inspectingPower: "attack" | "defense" | undefined;
function resetUI() {
  inspectMode = false;
  inspectReturn = "";
  assisting = false;
  reviewOpen = false;
  pendingMove = undefined;
  paymentIds = [];
  picker = undefined;
  inspectingPower = undefined;
  pendingAttack = undefined;
  triggerMode = undefined;
  strideDraft = undefined;
  clearTimeout(timer);
  zone = "";
  selected = "";
  preview = undefined;
  choices = [];
  skillMenu = [];
  skillDraft = undefined;
  phantom = undefined;
  discard = undefined;
}
let folded = false;
let lessonMoves: Move[] = [];
let run: Run | undefined;
let online: ReturnType<typeof matchmaking> | undefined;
let rivalArt = 1;
const journal = new Journal();
let burst:Row[]=[];
let turnOnly=false;
let lastSequence=0;
let matchKey="";
let cancelScene: ((draw?:boolean)=>void)|undefined;
let sceneFrame:Combat|undefined;
let liveLayer=false;
let waitingCheck:(()=>void)|undefined;
let waitingResult: { check: State; show: () => void } | undefined;
let drawVersion=0;
function recap(frame?:Combat){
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
let staleDraft=false;
const gear=()=>action("options",'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7" stroke-width="4" stroke-dasharray="3 2.5"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.2"/></svg>'+(online?'<i data-connection="'+online.connection+'"></i>':""),"matchGear","","Match options");
function receipt(){
 const skills = burst.filter(e => e.seat === 1 && e.kind === "skill").map(e => "Opponent · " + e.text);
 const notes=[...skills, ...highlights(burst)];
 burst=[];
 if(staleDraft){notes.unshift("Decision changed · selection cleared");staleDraft=false}
 if(!notes.length)return;
 const arena=root.querySelector(".arena");
 if(!arena)return;
 const node=document.createElement("div");
 node.className="eventReceipt";node.setAttribute("role","status");
 const unique=[...new Set(notes)];
 node.innerHTML="<strong>"+(unique.length>3?"Fight log · "+unique.length+" changes":"Resolution")+"</strong>"+unique.slice(0,3).map(x=>"<div>"+esc(x)+"</div>").join("");
 arena.append(node);
 if(presentation()!=="Reduced Motion")
 Array.from(node.children).forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(4px)"},{opacity:1,transform:"none"}],{duration:145,delay:i*85,fill:"both"}));
 window.setTimeout(()=>node.remove(),2200/data.prefs.speed);
}
let inSettings=false;
function findMatch(decks: Deck[], selectedDeck: string, ranked = false) {
  if (online) return;
  resetMatch();
  online = matchmaking(decks, selectedDeck, data.profile, (state, rival, matchId, submitted) => {
    if(submitted&&data.queuedVersion?.match!==matchId&&state.phase!=="over"){
      const {roundTwo,approvedSet,personaSet,supportSet,chainSet,eligibilitySet}=state.players[0];
      const key=versionOf(submitted,{roundTwo,approvedSet,personaSet,supportSet,chainSet,eligibilitySet,timing:state.legacyQueue?undefined:2});
      data.queuedVersion={match:matchId,key};
      save();
    }
    if (recordOnlineResult(data, matchId, state, rival.name)) {
      const row=data.onlineResults![0];
      if(data.queuedVersion?.match===matchId){row.deckVersion=data.queuedVersion.key;delete data.queuedVersion;}
      row.rivalPersona=state.players[1].field[1]?.key;
      save();
    }
    const previous = game;
    const base=guardDraft?.base??previous;
    const seq=online?.events.at(-1)?.seq??0;
    const sameMatch=matchKey===matchId;
    if(!sameMatch){matchKey=matchId;lastSequence=0}
    const recent=(online?.events??[]).filter(e=>e.seq>lastSequence);
    const recover=!!online?.recovered||!sameMatch||!!(recent.length&&recent[0].seq!==lastSequence+1);
    burst=previous&&!recover ? recent : [];
    lastSequence=Math.max(seq,lastSequence);
    if(sameMatch&&base&&sameDecision(base,state)){
      if(!inSettings&&zone==="Fight log")render(previous!);
      return;
    }
    staleDraft=!!(guardDraft||phantom||discard||selected||paymentIds.length)&&!!previous&&!online?.busy;
    resetUI();
    guardDraft = undefined;
    redraw.clear();
    if(state.phase==="over") options = confirmLeave = false;
    names[0] = esc(data.profile.name);
    names[1] = esc(rival.name);
    rivalArt = rival.art;
    game = state;
    if(inSettings){
      burst=[];
      if(state.phase!=="over")return;
      dismissMatchSettings();
      inSettings=false;
    }
    root.className = "";
    render(state, recover?undefined:base, !recover&&!!state.check && !previous?.check,recover);
    if (!sameMatch && state.phase==="opening") {
      const intro=document.createElement("div");
      intro.className="openingNames";
      intro.setAttribute("role","status");
      intro.innerHTML=crest(data.profile.art,"card-"+data.profile.art)+names[0]+" · VS · "+names[1]+
        crest(rival.art,"card-"+rival.art)+'<button type="button">Skip</button>';
      intro.querySelector("button")!.onclick=e=>{e.stopPropagation();intro.remove()};
      root.querySelector(".arena")?.append(intro);
      window.setTimeout(()=>intro.remove(),1750);
    }
    if(previous&&sameMatch&&recover)recap(recent.filter(e=>e.combat?.outcome).at(-1)?.combat);
  }, () => {
    online = undefined;
    resetMatch();
    identity();
    exitBoard("Fight");
  }, ranked);
}
let train: Training | undefined;
let playback: Run | undefined;
let frame = 0,
  rate = 1,
  playing = false,
  tick = 0;
let options = false,
  confirmLeave = false;
let pendingAttack: Extract<Move, { kind: "strike" }> | undefined;
let resumeZone = "";
function resetMatch() {
  forcedRun.reset();
  silenceScene();
  waitingCheck=undefined;
  waitingResult=undefined;
  cancelScene?.(false);
  cancelScene=sceneFrame=undefined;
  matchKey="";
  drawVersion++;
  if(inSettings)dismissMatchSettings();
  inSettings=false;
  journal.reset();burst=[];turnOnly=false;lastSequence=0;staleDraft=false;
  challenge = undefined;
  showHint = false;
  branch = undefined;
  replayPoints.clear();
  resetUI();
  redraw.clear();
  guardDraft = undefined;
  options = confirmLeave = playing = false;
  tick = 0;
  run = playback = train = game = undefined;
}
function identity(r?: Run) {
  names[0] = r ? esc(r.profile.name) : esc(data.profile.name);
  names[1] = r ? opponents[r.level].name : "Rin";
}
function launch(r: Run, fork?: { source: Run; frame: number }) {
  applyRewards(r.setup.lists[0].id);
  identity(r);
  const restored = recover(r);
  resetMatch();
  run = r;
  branch = fork;
  if (!r.test) {
    data.active = r;
    save();
  }
  game = restored.state;
  guardDraft = restored.draft;
  for (const id of r.redraw) redraw.add(id);
  if (r.selection) {
    restoreSelection(game, r.selection);
    const m = r.selection.confirmMove;
    if (m && legal(game).some((x) => JSON.stringify(m) === JSON.stringify(x)))
      pendingMove = m;
  }
  tick = Date.now();
  render(game);
}
function trainAt(index: number, guided: boolean, card = 0, value?: number) {
  resetMatch();
  folded = false;
  identity();
  const progress =
    guided && value === undefined && data.lessons[index] < 3
      ? data.checkpoints?.[index]
      : undefined;
  train = {
    index,
    guided,
    card,
    seed: progress?.seed ?? value ?? seed(),
    done: false,
    tip: "",
  };
  lessonMoves = progress?.moves.slice() ?? [];
  game = lessonMoves.reduce(apply, position(train));
  if (progress) {
    if (progress.guards.length) {
      guardDraft = new GuardDraft(game);
      for (const guard of progress.guards) game = guardDraft.add(guard);
    }
    selected = progress.selected;
    for (const id of progress.marks) redraw.add(id);
    if (progress.target)
      choices = legal(game).filter(
        (m) => m.kind === "strike" && m.from === 1 && m.to === 1,
      );
  }
  render(game);
}
// Re-create pickers only from legal options at the restored decision.
function restoreSelection(s: State, ui: NonNullable<Run["selection"]>) {
  if (actor(s) !== 0) return;
  const moves = legal(s);
  paymentIds = restorePayment(s, ui.paymentIds);
  selected = ui.card;
  triggerMode = ui.trigger;
  if (ui.stride && s.phase === "stride") {
    strideDraft = new StrideDraft(moves);
    for (const id of ui.stride) strideDraft.toggle(id);
  }
  const cost = ui.cost;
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
    if (ui.discard) discard?.draft.toggle(ui.discard);
  }
  const effect = ui.effect;
  if (effect?.kind === "skill") {
    const valid = moves.filter(
      (m): m is SkillMove =>
        m.kind === "skill" &&
        m.effect === effect.effect &&
        m.slot === effect.slot &&
        (m.slot >= 0 || m.target === effect.target),
    );
    if (valid.length) {
      skillDraft = new SkillDraft(valid);
      if (ui.target !== undefined && valid.some((m) => m.target === ui.target))
        skillDraft.target = ui.target;
      for (const i of ui.paid || []) skillDraft.togglePayment(i);
    }
  }
  if (ui.attacker !== undefined) {
    choices = moves.filter(
      (m) =>
        m.kind === "strike" && m.from === ui.attacker && m.to === ui.defender,
    );
    pendingAttack = choices.find(
      (m): m is Extract<Move, { kind: "strike" }> =>
        m.kind === "strike" && m.boost === ui.confirmedBoost,
    );
  }
}
function keepTime() {
  if (run && tick) {
    const now = Date.now();
    run.elapsed += Math.max(0, now - tick);
    tick = now;
  }
}
function storeSession() {
  if (!run) return;
  keepTime();
  run.guards = guardDraft?.entries.slice() || [];
  run.redraw = [...redraw];
  const a = choices[0]?.kind === "strike" ? choices[0] : undefined;
  run.selection = {
    card: selected,
    confirmMove: pendingMove,
    paymentIds: paymentIds.length ? paymentIds : undefined,
    discard: discard?.draft.selected,
    cost: discard?.cost,
    stride: strideDraft ? [...strideDraft.selected] : undefined,
    effect: skillDraft?.moves[0],
    target: skillDraft?.target,
    paid: skillDraft?.paid,
    attacker: a?.from,
    defender: a?.to,
    confirmedBoost: pendingAttack?.boost,
    trigger: triggerMode,
  };
  save();
}
function result(s: State) {
  if (!run) return;
  const done = run;
  if (!done.result) {
    keepTime();
    finish(data, done, s);
    save();
  }
  if (branch) {
    render(s);
    return;
  }
  resetMatch();
  endScreen(done);
}
function leave() {
  const destination = train ? "practice" : playback ? "replay" : "Home";
  resetMatch();
  exitBoard(destination);
}
function commit(
  s: State,
  m: Move,
  confirmed = false,
  batch?: ReturnType<typeof preparePayment>,
) {
  if (s !== game || playback || options || train?.done || online?.busy) return;
  if (!confirmed && !train && !actor(s) && caution(s, m)) {
    pendingMove = m;
    storeSession();
    render(s);
    return;
  }
  if (train) {
    train.tip = warning(train, s, m);
    if (train.tip) {
      resetUI();
      render(s);
      return;
    }
  }
  resetUI();
  const visualBase=guardDraft?.base??s;
  if (
    s.phase === "guard" &&
    !s.steps.length &&
    actor(s) === 0 &&
    m.kind !== "pass"
  ) {
    guardDraft ??= new GuardDraft(s);
    game = guardDraft.add(m);
  } else {
    if (online) {
      online.submit(batch ? batch.events.map(e=>e.move) : [...(guardDraft?.entries ?? []), m]);
      return;
    }
    const next = batch?.state ?? apply(s, m);
    burst=[];
    if(guardDraft){
      let current=guardDraft.base;
      for(const guard of guardDraft.entries){
        const updated=apply(current,guard);
        burst.push(...journal.commit(current,updated,guard));
        current=updated;
      }
    }
    if(batch) batch.events.forEach((e,i)=>burst.push(...journal.commit(e.state,batch.events[i+1]?.state??next,e.move)));
    else burst.push(...journal.commit(s,next,m));
    if (train?.guided) lessonMoves.push(...(guardDraft?.entries || []), m);
    if (run) {
      for (const guard of guardDraft?.entries || []) record(run, s, guard);
      if (batch) for (const e of batch.events) record(run, e.state, e.move);
      else record(run, s, m);
    }
    game = next;
    guardDraft = undefined;
    if (m.kind === "redraw") redraw.clear();
  }
  if (run && game.phase === "over") {
    keepTime();
    finish(data, run, game);
    if (run.campaign !== undefined && game.winner === 0)
      recordCampaignWin(run.campaign);
    save();
    return render(game, s);
  }
  if (train && completed(train, game, m)) {
    train.done = true;
    if (train.guided) {
      data.lessons[train.index] = 3;
      if (data.checkpoints) delete data.checkpoints[train.index];
      save();
    }
  }
  storeSession();
  render(game, guardDraft?s:visualBase, m.kind === "reveal");
}
const forcedRun = new AutomaticRun();
function pending(s: State, presented=false) {
  if (online) return;
  if (
    game !== s ||
    options ||
    playback ||
    train?.done ||
    root.classList.contains("menuRoot")
  )
    return;
  if (
    showHint ||
    (challenge !== undefined && challenges[challenge].evaluate(s) !== "play")
  )
    return;
  const automatic = automaticCheck(s);
  if (!automatic) forcedRun.reset();
  if (
    s.phase === "over" ||
    (!automatic && actor(s) !== 1) ||
    zone ||
    inspectingPower ||
    preview ||
    choices.length
  )
    return;
  clearTimeout(timer);
  timer = window.setTimeout(
    () => {
      if (
        game !== s ||
        options ||
        zone ||
        inspectingPower ||
        preview ||
        playback
      )
        return;
      if (automatic && (!forcedRun.accept(s,automatic) || automaticCheck(s)?.kind!==automatic.kind)) {
        receipt();
        return;
      }
      commit(
        s,
        automatic ??
          (challenge !== undefined
            ? challengeAI(challenge, s)
            : policy(s, run?.difficulty ?? run?.level ?? 1, run?.anchor, run?.aiProfile)),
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
let replayPoints = new Map<number, State>();
let recordingFinished: (() => void) | undefined;
function replay(r: Run, moments = false, jump=0) {
  identity(r);
  const { initial, points } = replayIndex(r, inReplayVideo);
  resetMatch();
  replayPoints = points;
  playback = r;
  reviewOpen = moments;
  momentType = "Key";
  rate = 1;
  frame = 0;
  game = initial;
  if(jump>0)seek(jump);else render(game);
}
function seek(next: number, autoplay=false) {
  if (!playback) return;
  resetUI();
  const n = Math.max(0, Math.min(playback.events.length, next));
  if (n === playback.events.length) playing = false;
  const point = n - (n % 16);
  let start = point;
  let state = replayPoints.get(point)!;
  if (game && frame >= point && frame <= n) {
    state = game;
    start = frame;
  }
  for (const e of playback.events.slice(start, n)) state = applyRecorded(state, e.move);
  const previous = autoplay && n === frame + 1 ? game : undefined;
  burst = previous ? publicEvents(previous,state,playback.events[n-1].move).map((e,i)=>({...e,seq:i+1})) : [];
  game = state;
  frame = n;
  render(game, previous, !!previous && !previous.check && !!game.check);
}
function transport(s: State) {
  const r = playback!,
    end = r.events.length;
  const msg =
    action("stopReplay", "‹ Back") +
    action("prevFrame", "◀") +
    action("player", playing ? "Pause" : "Play") +
    action("nextFrame", "▶");
  const last = r.events[frame - 1];
  return `<div class="transport">${msg}<input id="scrub" aria-label="Replay decision" type="range" min="0" max="${end}" value="${frame}"><small>${frame}/${end} · ${clock(last?.at || 0)} / ${clock(r.elapsed)}</small>${action("moments", "Key turns")}${action("speed", rate + "×")}${action("zone:Fight log", "Log")}${action("video", "↓ WebM", "videoLink", "", "Download full replay as WebM")}</div><div class="caption">${frame === end ? esc(r.result?.reason) : "Turn " + s.turn + " · " + s.phase + " · " + (last?.move.kind || "Start")}</div>`;
}
function openOptions(s: State) {
  clearTimeout(timer);
  resumeZone = zone;
  options = true;
  storeSession();
  tick = 0;
  render(s);
  root.querySelector<HTMLButtonElement>('[data-action="resumePlay"]')?.focus({preventScroll:true});
}
function matchMenu() {
  return pane(
    confirmLeave
      ? "Surrender this match?"
      : train
        ? "Practice options"
        : "Match options",
    confirmLeave
      ? action("forfeit", "Surrender", "primary") +
          action("cancelQuit", "Cancel", "quiet")
      : (online?'<p class="onlineNote"><span data-connection>'+esc(online.connection)+'</span> · Online clocks keep running</p>':"")+action("resumePlay", "Resume", "primary") +
          action("readLog", "Fight log", "quiet") +
          action("preferences", "Settings", "quiet") +
          (train
            ? action("retry", "Retry", "quiet") +
              action("exitTraining", "Exit", "quiet")
            : challenge !== undefined
              ? action("retryChallenge", "Restart", "quiet") +
                action("leaveChallenge", "Exit", "quiet")
              : branch
                ? action("retryBranch", "Retry decision", "quiet") +
                  action("returnReplay", "Original replay", "primary")
                : run?.test
                  ? action("endTest", "Return to editor", "primary") +
                    action("quit", "Surrender", "quiet")
                  : (online ? "" : action("saveExit", "Save & exit", "quiet")) +
                    action("quit", "Surrender", "quiet")),
  );
}
function coach(s: State) {
  const t = train!;
  if (t.done || s.phase === "over")
    return pane(
      t.done ? "Well played" : "Practice ended",
      `<p>${["Opening hand confirmed.", "Your formation has a new Ally.", "Boost added the power of the Ally directly behind your Persona.", "You guarded through the checks."][t.index] || "Try a different line."}</p>` +
        (t.guided && t.index < 3
          ? action("nextLesson", "Next lesson", "primary")
          : "") +
        action("retry", "Retry", "quiet") +
        (!t.guided ? action("newExample", "New example", "quiet") : "") +
        action("exitTraining", "Finish", "quiet"),
    );
  const step =
    t.index === 0
      ? redraw.size
        ? 1
        : 0
      : t.index === 1
        ? s.steps.length
          ? 1
          : s.phase === "main"
            ? 2
            : 0
        : t.index === 2
          ? choices.length
            ? 2
            : selected === "unit:0:1"
              ? 1
              : 0
          : s.phase !== "guard"
            ? 2
            : guardDraft
              ? 1
              : 0;
  if (t.guided && data.lessons[t.index] < 3) {
    data.lessons[t.index] = step;
    data.checkpoints ??= {};
    data.checkpoints[t.index] = {
      seed: t.seed,
      moves: lessonMoves.slice(),
      guards: guardDraft?.entries.slice() || [],
      selected,
      marks: [...redraw],
      target: choices.some((m) => m.kind === "strike"),
    };
    save();
  }
  const tip = t.tip || objectives[t.index]?.[step] || "Try a card or skill.";
  if (folded)
    return `<div class="coach folded">${action("toggleCoach", "Help")}</div>`;
  return `<div class="coach">${action("toggleCoach", "−", "fold", "", "Hide guidance")}<b>${t.guided ? "Lesson " + (t.index + 1) + " · " + (step + 1) + "/3" : "Practice"}</b> ${tip} ${action(t.guided ? "retryStep" : "retry", t.guided ? "Retry step" : "Retry")} ${action(t.guided ? "exitTraining" : "newExample", t.guided ? "Skip" : "New")} ${!t.guided ? action("exitTraining", "Exit") : ""}</div>`;
}
function custom(key: string, s: State) {
  if (online && s.phase === "over") {
    if (key === "onlineNext" || key === "onlineHome") online.finish(key === "onlineNext" ? "next" : "home");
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
  if (options) {
    if (key === "preferences") {
      inSettings=true;
      settingsOverlay(() => {
        inSettings=false;
        root.className = "";
        if(game)render(game,undefined,false,true);
      });
      return true;
    }
    if (key === "quit") confirmLeave = true;
    if (key === "cancelQuit") confirmLeave = false;
    if (key === "forfeit" && confirmLeave) {
      if (online) { online.quit(); return true; }
      result(s);
      return true;
    }
    if (key === "endTest" && run?.test) {
      resetMatch();
      exitBoard("Decks");
      return true;
    }
    if (key === "saveExit" && run) {
      storeSession();
      if (save()) {
        leave();
        return true;
      }
    }
    if (["close", "resumePlay", "readLog"].includes(key)) {
      if (confirmLeave) confirmLeave = false;
      else {
        options = false;
        tick = Date.now();
        zone =
          key === "readLog"
            ? "Fight log"
            : resumeZone === "Fight log"
              ? ""
              : resumeZone;
      }
    }
    if (!train || !["retry", "exitTraining"].includes(key)) {
      render(s);
      if(!options&&!zone)root.querySelector<HTMLButtonElement>(".matchGear")?.focus({preventScroll:true});
      return true;
    }
  }
  if (playback) {
    if (key === "stopReplay" || (key === "close" && !zone && !preview)) leave();
    else if (key === "video") {
      playing = false;
      render(s);
      downloadReplay(playback, rate);
    }
    else if (key === "speed") {
      rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1;
      render(s);
    } else if (key === "player") {
      playing = !playing;
      seek(frame === playback.events.length ? 0 : frame);
    } else if (key === "prevFrame" || key === "nextFrame") {
      playing = false;
      seek(frame + (key === "prevFrame" ? -1 : 1));
    } else if (key.startsWith("jump:")) {
      playing = false;
      seek(Number(key.slice(5)));
    } else if (/^(zone:|owner:|peek:|close|rules)/.test(key)) {
      playing = false;
      return false;
    } else if (key.startsWith("unit:") || key.startsWith("hand:")) {
      playing = false;
      preview = inspect(s, key);
      render(s);
    }
    return true;
  }
  if (train) {
    if (key === "retryStep") {
      resetUI();
      train.tip = "";
      if (train.index === 3) {
        trainAt(train.index, true, train.card, train.seed);
        return true;
      }
      if (train.index === 0) redraw.clear();
      if (train.index === 2 && s.phase === "battle" && data.lessons[2] > 0)
        selected = "unit:0:1";
      render(s);
      return true;
    }
    if (key === "toggleCoach") {
      folded = !folded;
      render(s);
      return true;
    }
    if (key === "exitTraining" || key === "home") {
      leave();
      return true;
    }
    if (key === "retry" || key === "newExample" || key === "nextLesson") {
      trainAt(
        train.index + (key === "nextLesson" ? 1 : 0),
        train.guided,
        train.card,
        key === "retry" ? train.seed : seed(),
      );
      return true;
    }
    train.tip = "";
    if (
      train.index === 2 &&
      key.startsWith("unit:") &&
      !["unit:0:1", "unit:1:1"].includes(key)
    ) {
      train.tip = "Use the center column. Boosters support directly ahead.";
      render(s);
      return true;
    }
  }
  if (key === "close" && pendingAttack && !zone && !preview) {
    pendingAttack = undefined;
    render(s);
    return true;
  }
  if (
    key === "close" &&
    !zone &&
    !selected &&
    !preview &&
    !choices.length &&
    !discard &&
    !phantom && !paymentIds.length &&
    !skillMenu.length &&
    !skillDraft &&
    !strideDraft &&
    !triggerMode
  ) {
    openOptions(s);
    return true;
  }
  if (key === "strikeNow" && pendingAttack) {
    commit(s, pendingAttack);
    return true;
  }
  return false;
}
function badge(s: State, id: Seat) {
  const p = s.players[id];
  const art = id ? (online ? rivalArt : opponents[(run ?? playback)?.level ?? 1].art) : ((run ?? playback)?.profile.art ?? data.profile.art);
  return `<div class="profile side${id}"><div class="portrait">${crest(art, id && !online ? undefined : "card-" + art)}</div><div><strong>${names[id]}</strong><small>${icon("hand")} ${p.hand.length} &nbsp; ${icon("layers")} ${p.deck.length}</small></div><div class="status">${actor(s) === id ? (automaticCheck(s) ? "CHECKING" : id ? names[1] + " TO ACT" : "YOUR MOVE") : "WAITING"}${online ? `<small data-clock="${id}">LIVE</small>` : `<small>${id ? "AI" : "OFFLINE"}</small>`}</div></div>`;
}
function zoneButtons(s: State) {
  const p = s.players[0];
  const items: [Slide, string, string, number][] = [
    ["G Zone", "gem", "#ffdc87", p.g.length],
    ["Order", "book-open", "#c6a6ff", p.orders.length],
    ["Bind", "link-2", "#ff95ca", p.bound.length + (p.hiddenBind?.length ?? 0)],
    ["Ride Deck", "square-arrow-up", "#43edff", p.ride.length],
    ["Soul", "layers-2", "#58fbd1", p.soul.length],
  ];
  return items
    .map(([name, img, color, count], i) =>
      action(
        "zone:" + name,
        icon(img) +
          `<strong>${name}</strong><em>${count}</em>` +
          icon(i < 3 ? "chevron-right" : "chevron-left"),
        "edge " + (i < 3 ? "left" : "right") + (zone === name ? " open" : ""),
        pos(i < 3 ? 10 : 2002, i < 3 ? 173 + 184 * i : 246 + 216 * (i - 3)) +
          ";--tone:" +
          color,
        name,
      ),
    )
    .join("");
}
function resources(s: State, id: Seat, moves: Move[]) {
  const p = s.players[id],
    n = p.damage.length;
  const heal = !id && moves.some((m) => m.kind === "heal");
  const paying =
    !id && (phantom?.route === 'flip' || (skillDraft && !skillDraft.needsTarget && skillDraft.cost > 0));
  const step = s.steps[0];
  const effectPay =
    !id &&
    !actor(s) &&
    step?.kind === "effect" &&
    (step.mode === "flip" || step.mode === "counter");
  const batch = effectPay && !train && payment(s);
  const dmg = Array.from({ length: 6 }, (_, i) => {
    const d = p.damage[i];
    if (d && effectPay && moves.some((m) => m.kind === "pick" && m.value === i))
      return action(
        (batch ? "stageDamage:" : "pick:") + i,
        d.up ? tile(d) : "",
        "damageItem payable " +
          (d.up ? (paymentIds.includes(d.id) ? "paid" : "") : "back"),
        "",
        stepTitle(step) + " · damage " + (i + 1),
      );
    if (d && (heal || (paying && d.up))) {
      const on = phantom?.resources.includes(d.id) || skillDraft?.paid.includes(i);
      return action(
        (heal ? "heal:" : "pay:") + i,
        d.up ? tile(d) : "",
        "damageItem payable " + (!d.up ? "back " : "") + (on ? "paid" : ""),
        "",
        (heal ? "Heal" : on ? "Deselect" : "Pay") +
          " damage " +
          (i + 1) +
          (d.up ? " " + info(d).name : " face down"),
      );
    }
    return `<span class="damageItem ${!d ? "empty" : d.up ? "" : "back"}">${d?.up ? tile(d) : ""}</span>`;
  }).join("");
  const summary = `<strong>DMG &nbsp;${n}/6 &nbsp; <span>↑ ${p.damage.filter((c) => c.up).length}</span></strong>`;
  const position = pos(290, id ? 6 : 445);
  return (
    (heal || paying || effectPay
      ? `<div class="damage side0" style="${position}">${summary + dmg}</div>`
      : action(
          "zone:Damage",
          summary + dmg,
          "damage side" + id,
          position,
          names[id] + " damage",
          id,
        )) +
    ["Deck", "Drop"]
      .map((z, j) => {
        const drop = p.drop.at(-1);
        return action(
          "zone:" + z,
          `<div class="stack ${j ? (drop ? "" : "empty") : "back"}">${j && drop ? tile(drop) : ""}<em>${j ? p.drop.length : p.deck.length}</em></div>${z}`,
          "pile side" + id,
          pos(1740, id ? 270 - j * 158 : 502 + j * 158),
          names[id] + " " + z,
          id,
        );
      })
      .join("")
  );
}
function formation(
  s: State,
  id: Seat,
  moves: Move[],
  focus: ReturnType<typeof battleFocus>,
) {
  const p = s.players[id];
  return p.field
    .map((u, i) => {
      const x = slotX(i),
        y = slotY(id, i);
      const pick = selected === "unit:" + id + ":" + i;
      const direct = fieldChoice(moves, id, i);
      const intercept =
        u && direct?.kind === "intercept"
          ? "+" + number(interceptShield(p, u))
          : undefined;
      const pendingTarget = stepTarget(s, moves, id, i);
      const target = phantom ? !id && phantom.eligible('ally', i) : skillDraft
        ? skillDraft.accepts(id, i)
        : !!pendingTarget ||
          !!direct ||
          moves.some(
            (m) =>
              (m.kind === "deploy" &&
                !id &&
                m.slot === i &&
                selected === "hand:" + m.id) ||
              (m.kind === "strike" &&
                id === 1 &&
                selected === "unit:0:" + m.from &&
                m.to === i),
          );
      const combat = roleFor(focus, id === s.active, i);
      const candidate = target && id !== s.active && focus?.preview && !combat;
      const label = u ? info(u).name : "empty";
      const role = i === 1 ? "Persona" : "Ally";
      const focused = (pick && reviewFieldPick(s) && pendingTarget) || (skillDraft?.side === id && skillDraft.target === i) || (!id && u && phantom?.allies.includes(u.id));
      const current = s.steps[0];
      const operation = current?.kind === "effect" ? current.approved?.op : undefined;
      const specific = current?.kind==="effect" && operation==="enemy"
        ? current.key===3013 ? "Soul" : [3010,3026].includes(current.key) ? "Choose" : "Retire"
        : operation ? ({
        rest: "Rest", restEnemy: "Rest", forceRide: "Ride", allySoul: "Soul",
        relocate: "Move", moveFront: "Move", moveBack: "Move", shift: "Move",
      } as Record<string,string>)[operation] : undefined;
      const hint = target
        ? phantom ? 'Retire' : pendingTarget
          ? s.steps[0].kind === "effect"
            ? specific ?? ((
                {
                  circle: u ? "Replace" : "Call",
                  material02: "Soul",
                  grant: "Power",
                  enemy: "Retire",
                  dive: "Soul",
                  sacrifice: "Retire",
                  bounce: "Return",
                } as Record<string, string>
              )[s.steps[0].mode] ?? s.steps[0].mode)
            : s.steps[0].kind === "vortex"
              ? "Retire"
              : s.steps[0].kind === "material"
                ? "Soul"
                : s.steps[0].kind === "inspire"
                  ? "+2K"
                  : u
                    ? "Replace"
                    : "Call"
          : direct
            ? (
                {
                  power: "+5K",
                  critical: "+1 ★",
                  stand: i === 1 ? "No stand" : "Stand",
                  intercept: "Intercept",
                } as Record<string, string>
              )[direct.kind]
            : skillDraft
              ? id
                ? "Retire"
                : "Call"
              : ""
        : "";
      const critical = unitCritical(s, id, i);
      const active =
        u &&
        (u.blaze
            ? "BLAZE"
            : u.under?.length
              ? "DRESS"
              : i === 1 && p.mate && !p.heart
                ? "LEGION"
                : "");
      const bonus = u && !intercept ? power(s,id,i) - info(u).power : 0;
      const area = action(
        `unit:${id}:${i}`,
        (u
          ? `<span class="physical ${u.rest ? "rest" : ""}">${tile(u, "field")}</span><span class="unitName">${short(u)}</span><strong class="${bonus>0?"raisedPower":bonus<0?"lowerPower":""}">${intercept ? shieldBadge(intercept) : number(power(s, id, i))}</strong>${active ? "<small>" + active + "</small>" : ""}<em>${i === 1 ? "P" : "A"}</em>`
          : i === 1
            ? "P"
            : "A") +
          criticalBadge(critical) +
          roleTag(combat, focus?.possible) +
          (hint
            ? `<b class="targetLabel">${focused ? "✓ " : ""}${hint}</b>`
            : ""),
        `unit side${id} ${i === 1 ? "lead" : ""} ${pick || focused ? "pick" : ""} ${target ? "target" : ""} ${combat} ${candidate ? "candidate" : ""}`,
        pos(x, y),
        `${names[id]} ${role} ${i >= 3 ? "back" : "front"} ${(i % 3) + 1} ${label}${critical >= 2 ? " Critical " + critical : ""} ${combat} ${focused ? "Selected " : ""}${hint}${intercept ? " " + intercept + " shield" : ""}`,
      );
      return (
        area +
        (u && (unitLines(s, id, i).length > 1 || critical >= 2 || u.frozen || restrained(p, i))
          ? action("buff:" + id + ":" + i, u.frozen || restrained(p, i) ? "⛓" : "Σ",
              "buffInfo", pos(x - 94, y + 42), "Inspect " + info(u).name + " modifiers")
          : "") +
        (i === 1
          ? action(
              "zone:Soul",
              icon("layers-2") + p.soul.length,
              "soul side" + id,
              pos(x + 68, y + 15),
              names[id] + " Soul",
              id,
            )
          : "")
      );
    })
    .join("");
}
function discardHand(hand: Card[], draft: DiscardDraft | StrideDraft) {
  return `<div class="handStrip discardHand" role="group" aria-label="Choose one card to discard">${hand
    .map((c) => {
      const pick =
        draft instanceof StrideDraft
          ? draft.selected.has(c.id)
          : draft.selected === c.id;
      return `<button data-action="hand:${c.id}" class="handCard ${pick ? "chosen" : ""}" aria-pressed="${pick}" aria-label="${info(c).name} in hand" ${draft.accepts(c.id) ? "" : "disabled"}>${tile(c)}<span>${short(c)}</span></button>`;
    })
    .join("")}</div>`;
}
function hand(s: State, moves: Move[]) {
  if (strideDraft) return discardHand(s.players[0].hand, strideDraft);
  if (discard) return discardHand(s.players[0].hand, discard.draft);
  const h = s.players[0].hand;
  if (phantom?.route === "copy") {
    const draft = phantom;
    return '<div class="handStrip discardHand">' + h.map((c,i) =>
      draft.eligible("copy",i)
        ? action("hand:" + c.id, tile(c) + "<span>" + short(c) + "</span>",
          "handCard" + (draft.resources.includes(c.id) ? " pick" : ""))
        : '<button disabled class="handCard">' + tile(c) + "</button>").join("") + "</div>";
  }
  const step = s.steps[0];
  if (
    !actor(s) &&
    step?.kind === "effect" &&
    ["discard", "return", "handSoul", "handCall"].includes(step.mode)
  )
    return (
      '<div class="handStrip discardHand">' +
      h
        .map((c, i) =>
          moves.some((m) => m.kind === "pick" && m.value === i)
            ? action(
                "pick:" + i,
                tile(c) + "<span>" + short(c) + "</span>",
                "handCard",
                "",
                esc(info(c).name),
              )
            : '<button disabled class="handCard">' + tile(c) + "</button>",
        )
        .join("") +
      "</div>"
    );
  if (s.phase === "guard" && actor(s) === 0) {
    return `<div class="handStrip guardHand" role="group" aria-label="Guard from hand">${h
      .map((c) => {
        const value = handGuardLabel(c, moves);
        const description = value ? value + " shield" : "Cannot guard";
        return `<button class="handCard" data-action="hand:${c.id}" aria-label="${info(c).name} in hand · ${description}" ${value ? "" : "disabled"}>${tile(c, "guard")}${shieldBadge(value ?? "—")}<span>${short(c)}</span></button>`;
      })
      .join("")}</div>`;
  }
  // A large fan leaves only a few pixels of each card exposed on a phone.
  if (h.length > 7) {
    const cards = h.map((c) => action(
      "hand:" + c.id,
      tile(c) + "<span>" + short(c) + "</span>",
      "handCard" + (selected === "hand:" + c.id ? " pick" : ""),
      "",
      info(c).name + " in hand",
    ));
    return '<div class="handStrip wideHand" role="group" aria-label="Hand · scroll for more cards">' + cards.join("") + "</div>";
  }
  const gap = Math.min(162, 676 / Math.max(h.length - 1, 1));
  return h
    .map((c, i) => {
      const a = i - (h.length - 1) / 2;
      return action(
        "hand:" + c.id,
        tile(c) + `<span>${short(c)}</span>`,
        "handCard " + (selected === "hand:" + c.id ? "pick" : ""),
        `left:${(990 + a * gap) / 21.6}%;--fan-top:${86.6 + Math.abs(a) * 0.2}%;--fan-angle:${a * 2}deg`,
        info(c).name + " in hand",
      );
    })
    .join("");
}
const slots = ["Left", "Persona", "Right", "Back L", "Back C", "Back R"];
function label(s: State, m: Move) {
  const [p, q] = s.players;
  const hand = (id: string) => info(p.hand.find((c) => c.id === id)!).name;
  const piece = (i: number) => slots[i] + " · " + short(p.field[i]!);
  switch (m.kind) {
    case "dress":
      return "overDress · " + hand(m.id) + " on " + piece(m.slot);
    case "divine":
      return (
        "Divine · bind " +
        short(p.drop.find((c) => c.id === m.id)!) +
        " for +5K"
      );
    case "gGuard":
      return (
        "G Guardian #" +
        (p.g.findIndex((g) => g.id === m.guardian) + 1) +
        " " +
        guardLabel(p.g.find((g) => g.id === m.guardian)!) +
        " · discard " +
        hand(m.id)
      );
    case "blitz":
      return (
        "Blitz · " +
        hand(m.id) +
        " " +
        guardLabel(p.hand.find((c) => c.id === m.id)!)
      );
    case "order":
      return "Set Order · " + hand(m.id);
    case "legion":
      return "Legion · return 4 from Drop";
    case "limit":
      return (
        "LB · " +
        mechanic("Flip", 1) +
        " · Damage card " +
        (p.damage.findIndex((c) => c.id === m.id) + 1) +
        " for +2K"
      );
    case "generation":
      return (
        "GB8 · Turn face up · G card " +
        (p.g.findIndex((g) => g.id === m.id) + 1) +
        " for +5K"
      );
    case "handRide":
      return "Ride " + hand(m.id);
    case "guard":
      return (
        hand(m.id) +
        " · " +
        guardLabel(p.hand.find((c) => c.id === m.id)!) +
        " shield"
      );
    case "intercept":
      return (
        "Intercept · " +
        piece(m.slot) +
        " +" +
        number(interceptShield(p, p.field[m.slot]!, s.attack?.boost))
      );
    case "sentinel":
      return hand(m.id) + " · Perfect guard";
    case "deploy":
      return (
        "Call · " +
        slots[m.slot] +
        (p.field[m.slot] ? " replacing " + short(p.field[m.slot]!) : "")
      );
    case "swap":
      return "Swap front and back · " + slots[m.slot];
    case "skill":
      if (m.effect==="approved" && m.slot===1 && p.field[1]?.key===3013) return m.target===-2?"Move opposing Allies to Soul":"Look at deck";
      if (m.effect === "approved" || m.effect === "activate")
        return (
          "Use " +
          short(
            m.slot === -2
              ? p.drop[m.target]
              : m.slot === -1
                ? p.hand[m.target]
                : p.field[m.slot]!,
          ) +
          " skill"
        );
      return (
        (
          {
            mill: "Move Guiding Zombie to Soul · Send three to Drop",
            rally: mechanic("Flip", 1) + " · Power +3,000 this turn",
            restore:
              paymentBadges(m) +
              " · Soul slots " +
              m.soul
                ?.map((id) => p.soul.findIndex((c) => c.id === id) + 1)
                .join(", ") +
              " · " +
              mechanic("Counter Flip", "all"),
            exchange: "Return Gancelot · search for Blaster Blade",
            scout: mechanic("Rest") + " Barcgal · Search for Llew or Flogal",
            insight: "Essence 1 · Inspect, draw and gain +3,000",
            supply: "Move to Soul · Draw 1",
            ignite: p.roundTwo ? "Vent 1 · Power +5,000" : "Ignite",
            bladeCall: "Call Blaster Blade · +3,000",
            recruit: "Call grade 2 or lower",
          } as Record<string, string>
        )[m.effect] ?? m.effect
      );
    case "strike":
      return (
        (m.boost ? "Boost" : "Solo") +
        " · " +
        offense(s, m.from, m.boost, m.to) +
        "K → " +
        short(q.field[m.to]!)
      );
    default:
      return m.kind;
  }
}
function promptBar(prompt: string, detail: string, buttons = "") {
  return `<div class="controls">${action("zone:Fight log", icon("scroll-text") + " Log", "logButton")}<div class="actionBox resolving" role="status"><small>${detail}</small><strong>${prompt}</strong>${buttons}</div></div>`;
}
const isExerciseMove = (m: Move) =>
  ["legion", "limit", "generation", "order", "dress", "divine"].includes(
    m.kind,
  );
function controls(s: State, moves: Move[]) {
  if (phantom) {
    const d = phantom;
    const flip = d.route === "flip";
    if (!d.route) return promptBar("Flip 2 or discard a copy", "Phantom Blaster · Also retire 3 Allies",
      "<div>" + action("phantom:flip","Flip 2","mini") + action("phantom:copy","Copy","mini") + action("close","Back","mini") + "</div>");
    const cost = flip ? "Flip 2" : "Discard 1 copy";
    const instruction = d.paid ? "Retire 3 Allies · " + d.allies.length + "/3"
      : flip ? "Choose damage · " + d.resources.length + "/2" : "Choose a copy to discard";
    return promptBar(instruction, cost + (d.paid ? " · +10K / ★ +1 this turn" : " · Retire 3 Allies"),
      "<div>" + action("close","Back","mini") + (d.ready ? action("phantom:confirm","Pay & retire","mini confirm") : "") + "</div>");
  }
  if (choices[0]?.kind === "strike") {
    const restriction = boostRestriction(s, choices[0].from);
    const buttons = pendingAttack
      ? action("strikeNow", "Attack", "primary advance")
      : choices
          .map((m, i) =>
            m.kind === "strike"
              ? action(
                  "do:" + i,
                  (m.boost ? "Boost " : "Solo ") +
                    previewBattle(s, m).attack +
                    "K",
                  m.boost ? "primary" : "quiet",
                )
              : "",
          )
          .join("");
    return (
      '<div class="controls attackOptions">' +
      (restriction ? "<small>" + restriction + "</small>" : "") +
      action("close", "Back", "quiet") +
      buttons +
      "</div>"
    );
  }
  if (strideDraft) {
    const sum = s.players[0].hand.reduce(
      (v, c) => v + (strideDraft?.selected.has(c.id) ? info(c).grade : 0),
      0,
    );
    return promptBar(
      "Discard · Grade " + sum + " / 3+",
      "Stride · Choose from hand",
      "<div>" +
        action("close", "Cancel", "mini") +
        (strideDraft.confirmed
          ? action("confirmStride", "Confirm", "mini confirm")
          : "") +
        "</div>",
    );
  }
  if (discard) {
    const chosen = s.players[0].hand.find(
      (c) => c.id === discard!.draft.selected,
    );
    return promptBar(
      chosen ? "Discard " + short(chosen) + "?" : "Choose a card to discard",
      discard.title,
      `<div>${action("close", "Cancel", "mini")}${chosen ? action("confirmDiscard", "Confirm", "mini confirm") : ""}</div>`,
    );
  }
  if (!actor(s) && ["find", "soul", "legion"].includes(s.steps[0]?.kind))
    return "";
  if (s.steps.length && !skillDraft)
    return actor(s)
      ? promptBar("Resolving…", names[1] + " · " + stepTitle(s.steps[0]))
      : stepControls(s, moves);
  if (!skillDraft && (s.phase === "drive" || s.phase === "damage")) {
    const label =
      (actor(s) ? names[1] + "’s" : "Your") + " " + s.phase + " check";
    const hints: Record<string, string> = {
      power: "+5K · Tap a unit",
      critical: "+1 ★ · Tap a unit",
      stand: mechanic("Stand") + " · Choose a unit",
      heal: "Tap damage to heal",
    };
    const effects = actor(s) || automaticCheck(s) ? [] : [...new Set(legal(s).map((m) => m.kind))];
    const buttons =
      effects.length > 1 || effects.includes("drawTrigger")
        ? "<div>" +
          effects
            .map((k) =>
              action(
                "trigger:" + k,
                k === "power" ? "+5K" : k === "drawTrigger" ? "Draw 1" : k,
                k === moves[0]?.kind ? "mini confirm" : "mini",
              ),
            )
            .join("") +
          "</div>"
        : "";
    hints.drawTrigger = "Draw 1";
    return promptBar(
      hints[moves[0]?.kind] ?? (s.check ? "Resolving…" : "Revealing…"),
      s.check ? label + " · " + short(s.check) : label,
      buttons,
    );
  }
  if (skillDraft) {
    const draft = skillDraft;
    const cost = draft.cost;
    const first = draft.moves[0];
    const source =
      first.slot === -2
        ? s.players[0].drop[first.target]
        : s.players[0].field[first.slot]!;
    const target =
      draft.target === undefined
        ? ""
        : draft.side === 1
          ? "Retire " + short(s.players[1].field[draft.target]!)
          : slots[draft.target];
    const paid = draft.paid.length === cost;
    const message = draft.needsTarget
      ? "Tap an opposing Ally"
      : !paid
        ? mechanic("Flip", cost) +
          " · Tap Damage " +
          draft.paid.length +
          "/" +
          cost
        : paymentBadges(draft.moves[0]);
    return promptBar(
      message,
      (target || short(source) + " · " + draft.moves[0].effect) +
        (cost ? " · " + resourceCost(s, "Flip " + cost).changes : ""),
      `<div>${action("close", "Cancel", "mini")}${draft.confirmed ? action("confirmSkill", "Confirm", "mini confirm") : ""}</div>`,
    );
  }
  const turn = actor(s) === 0;
  const guardCount = guardDraft?.entries.length ?? s.attack?.guards.length ?? 0;
  let hint = "",
    button = "",
    extra = "";
  const mini = (id: string, t: string) => action(id, t, "mini");
  if (s.phase === "ride") {
    button = "Skip ride";
    if (moves.some((m) => m.kind === "ride")) {
      extra = mini("rides", "Ride deck");
      hint = "Or tap hand";
    } else {
      hint = moves.some((m) => m.kind === "handRide")
        ? "Ride from hand or skip"
        : "No ride available";
    }
  }
  if (s.phase === "stride") {
    button = "Skip Stride";
    extra = mini("special", "Stride");
    hint = "Discard grade 3+";
  }
  if (s.phase === "main") {
    button = s.turn === 1 ? "End turn" : "Battle phase";
    hint = "Call or use skill";
    extra = mini("handAll", "Hand");
    if (moves.some((m) => m.kind === "skill" && m.slot === -2))
      extra += mini("revive", "Drop skills");
    if (moves.some(isExerciseMove)) extra += mini("special", "More");
  }
  if (s.phase === "battle") {
    button = "End turn";
    hint = "Choose attacker";
  }
  if (s.phase === "guard") {
    button = moves.some(m=>m.kind==="pass") ? guardCount ? "Confirm guard" : "No guard" : "";
    if(!button)hint="Choose another guard from hand";
    if (
      moves.some(
        (m) =>
          m.kind === "guard" ||
          m.kind === "sentinel" ||
          m.kind === "blitz" ||
          m.kind === "gGuard",
      )
    )
      extra = mini("defend", "Guard");
    if (turn && moves.length + guardCount > 1)
      extra += mini("assist", "Suggest");
    if (guardCount) extra += mini("zone:Guardians", "Edit · " + guardCount);
    else if (moves.length > 1) hint = "Tap a guard";
  }
  if (selected && turn && s.phase !== "stride") {
    const c = inspect(s, selected)!;
    hint = short(c);
    extra = mini("detail", "Info");
    if (s.phase === "guard" && s.attack!.guards.length) {
      extra += mini("zone:Guardians", "Edit");
      hint = "";
    }
    if (selected.startsWith("hand:")) {
      if (moves.some((m) => m.kind === "handRide" && m.id === c.id))
        extra += mini("fromHand", "Ride");
      if (
        s.phase === "main" &&
        moves.some(
          (m) =>
            m.kind === "skill" &&
            m.slot === -1 &&
            s.players[0].hand[m.target]?.id === c.id,
        )
      )
        extra += mini("exchange", c.key === 2069 ? "Ride skill" : "Exchange");
      if (s.phase === "main")
        hint = moves.some((m) => m.kind === "deploy" && m.id === c.id)
          ? "Pick circle"
          : c.key === 2069 && extra.includes("Ride skill")
            ? "Ride from hand"
            : "Grade too high";
      if (
        s.phase === "guard" &&
        moves.some(
          (m) =>
            (m.kind === "guard" ||
              m.kind === "sentinel" ||
              m.kind === "blitz" ||
              m.kind === "gGuard") &&
            m.id === c.id,
        )
      )
        extra += mini("defend", "Guard");
    } else {
      const i = Number(selected.slice(-1));
      if (
        s.phase === "guard" &&
        moves.some(
          (m) =>
            m.kind === "guard" ||
            m.kind === "sentinel" ||
            m.kind === "blitz" ||
            m.kind === "gGuard",
        )
      )
        extra += mini("defend", "Guard");
      if (s.phase === "battle") {
        const attacks = moves.filter(m => m.kind === "strike" && m.from === i);
        const best = attacks.find(m => m.kind === "strike" && m.boost) ?? attacks[0];
        hint = best?.kind === "strike"
          ? (best.boost ? "Boosted " : "Solo ") + previewBattle(s, best).attack + "K · Pick target"
          : "Cannot attack";
      }
      if (s.phase === "main") {
        if (i % 3 !== 1) extra += mini("swap", "Swap");
        if (moves.some((m) => m.kind === "skill" && m.slot === i))
          extra += mini("skill", "Skill");
        if (extra.includes("Skill")) hint = "";
      }
    }
  }
  return `<div class="controls">${action("zone:Fight log", icon("scroll-text") + " Log", "logButton")}<div class="actionBox"><div>${turn ? extra : ""}<small>${turn ? hint : ""}</small></div>${turn ? action("advance", button + " ›", "primary advance") : '<span class="thinking">' + names[1] + " · " + s.phase + "</span>"}</div></div>`;
}
function eventHistory(s:State){
 const rows=online?.events??journal.rows;
 if(!rows.length||playback)return "";
 return action("filterEvents",turnOnly?"All turns":"This turn","mini")+
 (rows[0].seq>1?"<small>Recent events from #"+rows[0].seq+"</small>":"")+
 rows.filter(e=>!turnOnly||e.turn===s.turn).slice().reverse().map(e=>{
   const html="<small>"+names[e.seat]+" · Turn "+e.turn+" · "+esc(e.phase)+" · #"+e.seq+"</small>"+esc(e.text);
   const cls="eventRow side"+e.seat;
   return e.key?action("eventCard:"+e.key,html,cls):'<div class="'+cls+'">'+html+'</div>';
 }).join("");
}
function panel(s: State) {
  if (!zone) return "";
  const left = ["G Zone", "Order", "Bind", "Damage"].includes(zone);
  let content = "";
  if (zone === "Guardians") {
    const guards = guardianCards(s);
    const editable = guardDraft && s.phase === "guard" && actor(s) === 0;
    content =
      "<p>" +
      guards.length +
      (guards.length === 1 ? " guard · +" : " guards · +") +
      (s.attack?.shield ?? 0) +
      "K" +
      (s.attack?.blocked ? " · Perfect" : "") +
      "</p>" +
      (editable ? "<p>Remove to return cards and costs.</p>" : "") +
      guards
        .map((c, i) => {
          const label = shieldInPlay(s, c);
          const inspect = action(
            "peek:" + other(s.active) + ":" + c.id,
            tile(c, "guard"),
            "thumb",
          );
          const fixed = s.attack?.fixedGuards ?? 0;
          const remove =
            editable && i >= fixed
              ? action(
                  "removeGuard:" + (i - fixed),
                  "Remove",
                  "mini",
                  "",
                  "Remove " + info(c).name,
                )
              : "";
          return `<div class="guardRow">${inspect}<div>${shieldBadge(label)}${remove}</div></div>`;
        })
        .join("") +
      (editable
        ? action("clearGuards", "Clear all", "quiet") +
          action("close", "Done", "quiet")
        : "");
  } else if (zone === "Fight log") {
    content =
      (playback
        ? playback.events
            .slice(0, frame)
            .map((e, i) =>
              action(
                "jump:" + (i + 1),
                i +
                  1 +
                  " · " +
                  (e.phase || "") +
                  " · " +
                  names[e.seat] +
                  " · " +
                  e.move.kind,
                "mini",
              ),
            )
            .reverse()
            .join("")
        : action("rules", "Rules", "quiet")) +
      (playback ? "" : action("options", "Match options", "quiet")) +
      eventHistory(s) +
      (run ? "<p>Turn " + s.turn + " · " + s.phase + "</p>" : "") +
      (turnOnly&&!playback?[]:s.log)
        .slice()
        .reverse()
        .map(
          (l, i) =>
            resultDetail(
              s.battles?.find((b) => b.logIndex === s.log.length - 1 - i),
            ) + logLine(s, l),
        )
        .join("");
  }
  const body = isFieldZone(zone)
    ? zoneContent(s, zone)
    : drawerHeader(
        zone,
        zone === "Fight log" ? action("newest", "↑ Newest", "mini") : "",
      ) + content;
  return `<div class="mask" data-action="close"></div><aside class="${left ? "l" : "r"}">${body}</aside>`;
}

function publicLogCards(s: State) {
  return [
    ...s.players.flatMap((p) => [
      ...p.field,
      ...p.drop,
      ...p.soul,
      ...p.orders,
      ...p.bound,
      ...p.damage.filter((c) => c.up),
      ...p.g.filter((c) => c.up),
    ]),
    s.check,
    ...(s.attack ? guardianCards(s) : []),
  ].filter((c): c is Card => !!c);
}
function logLine(s: State, line: string) {
  const card = publicLogCards(s).find((c) => line.includes(info(c).name));
  if (!card) return "<p>" + skillText(line) + "</p>";
  const title = info(card).name;
  const at = line.indexOf(title);
  return (
    "<p>" +
    skillText(line.slice(0, at)) +
    action("peek:0:" + card.id, esc(title), "logCard") +
    skillText(line.slice(at + title.length)) +
    "</p>"
  );
}
function drawerHeader(title: string, tabs = "") {
  return `<header>${title}${action("close", "×", "x", "", "Close drawer")}${tabs}</header>`;
}

function zoneContent(s: State, name: FieldZone) {
  const id = zoneOwner;
  const p = s.players[id];
  const { cards, count } = zoneView(s, id, name);
  const tabbed = isSlide(name);
  const title = tabbed
    ? name
    : `<span class="zoneTitle side${id}">${id ? names[id] + "’s" : "Your"} ${name} · ${count}</span>`;
  const tabs = tabbed
    ? `<div class="zoneTabs" role="tablist" aria-label="${name} owner">${(
        [0, 1] as const
      )
        .map((seat) => {
          const active = seat === id;
          const label = seat ? names[seat] : "Mine";
          const size = zoneView(s, seat, name).count;
          return `<button class="side${seat}" id="owner-${seat}" role="tab" aria-controls="zoneCards" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-action="owner:${seat}">${label}<span>${size}</span></button>`;
        })
        .join("")}</div>`
    : "";

  const notes: string[] = [];
  if (name === "Deck") notes.push("Draw order hidden");
  if (name === "Ride Deck")
    notes.push(
      (id ? "Public history" : "Ride line & history") + " · " + count + " left",
    );
  if (name === "Soul") {
    notes.push(info(p.field[1]!).name);
    if (p.mate) notes.push("Legion mate · " + info(p.mate).name);
  }
  if (name === "G Zone" && p.heart) notes.push("Heart · " + info(p.heart).name);
  if (!cards.length && name !== "Deck") notes.push("Empty");

  const grid = cards
    .map((c) => {
      if (!c)
        return '<div class="back concealed" role="img" aria-label="Face-down card"></div>';
      let status = "";
      if (name === "G Zone") status = c.up ? "↑ Used · " : "↓ Ready · ";
      if (name === "Damage" && !c.up) status = "↓ Spent · ";
      return action(
        "peek:" + id + ":" + c.id,
        portrait(c, 0, status.replace(/ · $/, "")),
        "thumb",
        "",
        status + info(c).name,
      );
    })
    .join("");
  const panel = tabbed
    ? `id="zoneCards" role="tabpanel" aria-labelledby="owner-${id}" tabindex="0"`
    : "";
  return (
    drawerHeader(title, tabs) +
    `<section class="side${id} zoneList" ${panel}>${notes.map((note) => "<p>" + note + "</p>").join("")}<div class="group">${grid}</div></section>`
  );
}

function publicRecap(s: State) {
  const recent=online?.events.flatMap(e=>e.combat?.outcome?[e.combat]:[])??[];
  const last=recent.at(-1);
  const summary=last ? "<p>Last public battle · "+esc(last.outcome!)+" · "+number(last.attack)+" vs "+number(last.defense)+"</p>" : "";
  return "<p>Turn "+s.turn+" · You "+s.players[0].damage.length+"/6 · Opponent "+s.players[1].damage.length+"/6</p>"+summary;
}

function dialog(s: State) {
  const p = s.players[0];
  if (online && s.phase === "over") return pane(
    s.winner === undefined ? "Match ended" : s.winner === 0 ? "Victory" : "Defeat",
    "<p>" + esc(s.reason ?? "Match complete") + "</p>" + publicRecap(s) +
    (online.ranked ? "<p>Ranked · See your rating and awards under Fight → Ranked.</p>" : "") +
    action("onlineNext","Find Next Match","primary") + action("onlineHome","Back to Fight","quiet"),
  );
  if (options) return matchMenu();
  if (preview) {
    const c = preview;
    const side = s.players[0].field.some(u => u?.id === c.id) ? 0 : 1;
    const slot = s.players[side].field.findIndex(u => u?.id === c.id);
    const extra = skillsFor(c,!!s.players[0].roundTwo,!!s.players[0].approvedSet,!!s.players[0].personaSet,!!s.players[0].supportSet,!!s.players[0].chainSet).filter(a=>!("offNationOnly" in a && a.offNationOnly)).map((a,i) => {
      const costs = resourceBranches(s, c, a).map(b =>
        "<br><small>" + esc([b.cost, ...b.missing, b.changes].filter(Boolean).join(" · ")) + "</small>").join("");
      return "<p><b>" + (i+1) + " · " + a.timing + "</b> " + esc(availability(s,c,a)) +
        " · " + esc(a.duration) + costs + "</p>";
    }).join("");
    return '<div class="shade inspectShade"><section role="dialog" aria-modal="true" aria-label="Card details" class="dialog readCard">' +
      '<header>' + backButton() + "Card details" + (slot >= 0 ? " · Critical " + unitCritical(s, side, slot) : "") + '</header>' +
      detail(c,zone==="Guardians" ? shieldInPlay(s,c) : undefined) +
      '<div class="conditions">' + extra + '</div>' + unitDetail(s,c) +
      (s.attack ? "<p>" + esc(forecast(s)) + "</p>" : "") + '</section></div>';
  }
  const extra = extraDialog(s);
  if (extra) return extra;
  if (run && s.phase === "over") return "";
  if (playback) return "";
  if (train && (train.done || s.phase === "over")) return coach(s);
  if (s.phase === "opening")
    return pane(
      "Choose turn order",
      s.active
        ? "<p>" + names[1] + " won the toss and is choosing…</p>"
        : "<p>You won the toss. The first player skips their first battle.</p>" +
            action("first:0", "Go first", "primary") +
            action("first:1", "Go second", "quiet"),
    );
  if (zone === "Rules")
    return pane(
      "Legacy Prem · Quick guide",
      `<p>For Ride Deck and discard costs, tap a card in hand, then confirm. To ride from hand, select a unit and tap Ride. Tap a hand unit, then a highlighted circle to call. P marks your Persona and A marks an Ally. Tap your unit twice for its skills and power sources. During battle, tap ATK or DEF for the full breakdown.</p>
 <p>Front units attack. Boost with a standing grade 0 or 1 behind them. Edit guards until you confirm. Ties hit. A grade 3 Persona normally gets two checks. Checks reveal automatically. Choose trigger order with the effect buttons. Tap highlighted targets. A deck search commits its cost before revealing cards.</p>
 <p>Every grade 3 starts at 11K. Six damage or an empty deck loses. Eligible decks can Stride after riding. Tap More for additional Main skills when available.</p>${keywordGuide()}${backButton()}`,
    );
  if (zone === "Hand")
    return pane(
      "Your hand",
      '<div class="opening wrap">' +
        p.hand
          .map((c) => action("hand:" + c.id, portrait(c), "thumb"))
          .join("") +
        "</div>" +
        backButton(),
    );
  if (skillMenu[0]?.slot === -2)
    return pane(
      "Drop skills",
      '<div class="choose">' +
        [...new Set(skillMenu.map((m) => m.target))]
          .map((i) =>
            action(
              "dropSkill:" + i,
              esc(info(p.drop[i]).name) + " · #" + (i + 1),
              "quiet",
            ),
          )
          .join("") +
        "</div>" +
        backButton(),
    );
  if (skillMenu.length) {
    const c = p.field[skillMenu[0].slot]!;
    return pane(
      "Choose skill",
      detail(c) +
        [...new Set(skillMenu.map((m) => m.effect))]
          .map((id) => {
            const move = skillMenu.find((m) => m.effect === id)!;
            return action(
              "activate:" + id,
              paymentBadges(move) +
                " " +
                (id === "restore"
                  ? mechanic("Counter Flip", "all")
                  : id === "fury"
                    ? "Power +3,000 · Critical +1"
                    : id === "bladeCall" ? "Blaster Blade · +3,000" : id === "recruit" ? "Grade 2 or lower" : esc(id)),
              "quiet",
            );
          })
          .join("") +
        backButton(),
    );
  }
  if (choices[0]?.kind === "strike") return "";
  const decisionPane = stepDialog(s);
  if (decisionPane) return decisionPane;
  if (choices.length) {
    const m = choices[0];
    const card =
      m.kind === "deploy" ||
      m.kind === "handRide" ||
      m.kind === "guard" ||
      m.kind === "sentinel"
        ? p.hand.find((c) => c.id === m.id)
        : m.kind === "skill"
          ? m.slot === -1
            ? p.hand[m.target]
            : m.slot === -2
              ? p.drop[m.target]
              : p.field[m.slot]
          : s.check;
    const title =
      m.kind === "deploy"
        ? "Call"
        : m.kind === "skill"
          ? "Use skill"
          : s.phase === "guard"
            ? "Guard"
            : m.kind === "handRide"
              ? "Ride from hand"
              : "Move";
    return pane(
      title,
      (s.phase === "guard"
        ? `<p>${offense(s, s.attack!.from, s.attack!.boost)}K attack · ${defense(s)}K defense · ${s.attack!.drive} checks left</p>`
        : card
          ? detail(card)
          : "") +
        '<div class="choose">' +
        choices
          .map((v, i) =>
            action(
              "do:" + i,
              label(s, v),
              choices.length === 1 ? "primary" : "quiet",
            ),
          )
          .join("") +
        "</div>" +
        backButton(),
    );
  }
  if (s.phase === "redraw") {
    if (actor(s) === 1)
      return (
        '<div class="shade deal"><div><h2>Starting hand</h2><small>' +
        names[1] +
        ' is choosing cards…</small><div class="dealt">' +
        p.hand.map((c) => "<div>" + face(c.key) + "</div>").join("") +
        "</div></div></div>"
      );
    return `<div class="shade deal"><div><h2>Opening hand</h2><small>${s.active ? names[1] + " goes first" : "You go first"} · Select cards to redraw</small>
 <div class="dealt">${p.hand.map((c) => action("swapCard:" + c.id, face(c.key) + (redraw.has(c.id) ? "<b>↻</b>" : ""), redraw.has(c.id) ? "marked" : "")).join("")}</div>
 ${action("keepAll", "Keep all", "quiet")} ${action("keep", "Redraw " + redraw.size, "primary")} ${action("rules", "How to play", "quiet")}</div></div>`;
  }
  return "";
}
function flipCheck(id: Seat, s: State, timing: ReturnType<typeof checkTiming>) {
  const { delay, duration } = timing;
  if (!duration) {
    if (s.check && info(s.check).trigger) cueSound("trigger");
    return;
  }
  const pile = root.querySelector<HTMLElement>(
    `.pile.side${id}[data-action="zone:Deck"] .stack`,
  )!;
  const card = root.querySelector<HTMLElement>(".revealCard")!;
  const source = pile.getBoundingClientRect(),
    dest = card.getBoundingClientRect();
  const x = source.left + source.width / 2 - dest.left - dest.width / 2;
  const y = source.top + source.height / 2 - dest.top - dest.height / 2;
  const flip=card.animate(
    [
      {
        transform: `translate(${x}px,${y}px) rotateY(180deg) scale(${source.width / dest.width})`,
      },
      {
        transform: `translate(${x * 0.46}px,${y * 0.46}px) rotateY(95deg) scale(1.08)`,
        offset: 0.46,
      },
      { transform: "translate(0,0) rotateY(0deg) scale(1)" },
    ],
    { delay, duration, fill: "backwards", easing: "cubic-bezier(.25,.65,.35,1)" },
  );
  let announced = false;
  const announce = () => {
    if (!announced && card.isConnected && (game===s || waitingResult?.check===s) &&
        s.check && info(s.check).trigger) {
      announced = true;
      cueSound("trigger");
    }
  };
  if (delay) {
    const arena = card.closest<HTMLElement>(".arena")!;
    const reveal = card.parentElement!;
    const deck = pile.parentElement!;
    // Keep the deck back, prompt and highlights neutral until the card
    // actually turns. The animation clock also follows tab suspension.
    arena.classList.add("sixthPending");
    deck.classList.add("lastDeck");
    reveal.setAttribute("aria-hidden", "true");
    const choices=arena.querySelectorAll<HTMLElement>(":is(.unit.target,.damageItem.payable,.actionBox,.targetLabel,.coach):not([inert])");
    choices.forEach(node=>{node.inert=true});
    cueSound("heartbeat");
    const release = () => {
      choices.forEach(node=>{node.inert=false});
      arena.classList.remove("sixthPending");
      deck.classList.remove("lastDeck");
      reveal.removeAttribute("aria-hidden");
    };
    let raf = 0;
    const read = () => {
      if (!card.isConnected) return;
      if (Number(flip.currentTime) >= delay) deck.classList.remove("lastDeck");
      if ((flip.effect?.getComputedTiming().progress ?? 0) >= .5) {
        release();
        announce();
      }
      else raf = requestAnimationFrame(read);
    };
    raf = requestAnimationFrame(read);
    const pauseHidden = () => { if(document.hidden) { announced=true; flip.cancel(); } };
    document.addEventListener("visibilitychange",pauseHidden);
    const clear = () => {
      document.removeEventListener("visibilitychange",pauseHidden);
      cancelAnimationFrame(raf);
      release();
    };
    void flip.finished.then(clear, clear);
  }
  // The movement watchdog can end a slow first paint by cancelling the
  // animation. Its card still becomes visible. Superseded or hidden boards
  // must stay silent.
  void flip.finished.then(announce, () => {
    if (!document.hidden && !card.closest(".moving")) announce();
  });
  return flip;
}
function render(s: State, previous?: State, flipped = false, undo = false) {
  if(undo) forcedRun.reset();
  silenceScene();
  // The server can collect damage while this client is still showing the
  // strike or turning the sixth card. Queue only the terminal paint. A
  // playable decision, reconnect or inspection always supersedes it.
  if (online && !undo && !document.hidden && !options && !zone &&
      previous?.phase === "damage" && previous.check &&
      s.phase === "over" && s.players[actor(previous)].damage.length >= 6 &&
      (waitingCheck || root.querySelector(".moving .reveal.flipping"))) {
    const finalRows = burst;
    burst = [];
    waitingResult = { check: previous, show: () => {
      burst = finalRows;
      render(s, previous);
    }};
    return;
  }
  if (waitingResult?.check !== s) waitingResult = undefined;
  // One automatic reveal can arrive before the hit has finished playing.
  // Hold only its paint. The online client and clock have already advanced.
  if (
    online &&
    previous &&
    !undo &&
    flipped &&
    s.check &&
    cancelScene &&
    !waitingCheck &&
    sceneFrame?.outcome &&
    !options &&
    !zone &&
    (actor(s) !== 0 || automaticCheck(s))
  ) {
    const revealRows = burst;
    waitingCheck = () => {
      burst = revealRows;
      render(s, previous, flipped);
    };
    return;
  }
  waitingCheck = undefined;
  const interrupted = sceneFrame;
  cancelScene?.(false);
  cancelScene = sceneFrame = undefined;
  const version = ++drawVersion;
  clearTimeout(timer);
  const arena = root.querySelector<HTMLElement>(".arena");
  const frame = burst.find((e) => e.combat)?.combat;
  const mode=presentation();
  const reduced=mode==="Reduced Motion";
  const playbackOptions={mode,skipped:()=>{ignoreClick=performance.now()+260},offline:!online && !inReplayVideo,manual:data.prefs.stepEffects && !inReplayVideo,sound:cueSound,silence:silenceScene};
  if (
    previous &&
    arena?.querySelector(".middle") &&
    !undo &&
    !guardDraft &&
    !options &&
    !zone &&
    !preview &&
    !document.hidden
  ) {
    const speed = playback ? rate : data.prefs.speed;
    const plan = preparePresentation(
      arena,
      previous,
      s,
      burst,
      speed,
      reduced,
      tile,
      mode,
    );
    if (plan.steps.length) {
      const { played } = plan;
      const arriving = plan.steps.some(step => step.kind === "ride" || step.kind === "call");
      const decision =
        online && s.phase !== "over" && !actor(s) && !automaticCheck(s);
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
      burst = burst.filter(
        (e) =>
          !(
            (played.battle && e.combat) ||
            (played.cost && e.kind === "cost") ||
            (played.status && e.kind==="status" && e.slot!==undefined) ||
            (played.power && e.kind === "power")
          ),
      );
      sceneFrame = frame;
      const finish = () => {
        if (version !== drawVersion) return;
        cancelScene = sceneFrame = undefined;
        if (waitingCheck) {
          const resume = waitingCheck;
          waitingCheck = undefined;
          resume();
        } else if (game === s || waitingResult?.check === s)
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
        liveLayer = true;
        const clear = (draw = true) => {
          arena.remove();
          liveLayer = false;
          cancelScene = sceneFrame = undefined;
          if (draw && game === s && version === drawVersion) land?.();
        };
        const stop = playSteps(arena, plan.steps, clear,playbackOptions);
        cancelScene = (draw) => {
          stop(false);
          clear(draw);
        };
        return;
      }
      cancelScene = playSteps(arena, plan.steps, finish,playbackOptions);
      return;
    }
  }
  drawBoard(s, previous, flipped, undo);
  if (interrupted && !undo && online) recap(interrupted);
}
function drawBoard(
  s: State,
  previous?: State,
  flipped = false,
  undo = false,
  played?: Played,
  defer?: (land: () => void) => void,
) {
  const version = drawVersion;
  const mode=presentation();
  const animate =
    previous &&
    !undo &&
    !guardDraft &&
    !document.hidden &&
    prepareMovement(
      root,
      previous,
      s,
      played?.owned,
      travelRate(mode,playback ? rate : data.prefs.speed),
      expanded(mode)?95:28,
      burst,
    );
  const speed = playback ? rate : data.prefs.speed;
  const reduced=mode==="Reduced Motion";
  const showSkills =
    !undo &&
    !options &&
    !preview &&
    !zone &&
    !(guardDraft && s.phase === "guard") &&
    (previous || (game === s && !playback))
      ? prepareSkillCues(root, previous, s, speed, reduced, played?.skills)
      : undefined;
  // A second trigger decision may follow immediately. Keep the first cue for
  // its original lifetime if its recipient hasn't moved. Never carry it over a seek.
  const continuing =
    previous && !undo && previous.turn === s.turn
      ? Array.from(root.querySelectorAll<HTMLElement>(".changeLabel"))
      : [];
  const resume = (check?: Animation) => {
    showSkills?.();
    if (!playback && ((!undo && burst.length) || staleDraft)) receipt();
    for (const node of continuing) {
      const [seat, slot] = node.dataset.slot!.split("-").map(Number);
      if (s.players[seat].field[slot]?.id === node.dataset.unit)
        root.querySelector(".arena")?.append(node);
    }
    if (previous && !undo && !guardDraft&&!played?.status)
      showChanges(root, previous, s, speed, reduced, played?.power);
    if (
      previous &&
      previous.turn === s.turn &&
      !undo &&
      !reduced &&
      !played?.power &&
      !guardDraft
    ) {
      for (const side of [0, 1] as const)
        s.players[side].field.forEach((unit, i) => {
          if (
            unit &&
            previous.players[side].field[i]?.id === unit.id &&
            power(s, side, i) !== power(previous, side, i)
          ) {
            root
              .querySelector(
                '[data-action="unit:' + side + ":" + i + '"] strong',
              )
              ?.animate(
                [
                  { color: "#ffe08c", scale: "1.22" },
                  { color: "white", scale: "1" },
                ],
                { duration: 460 / data.prefs.speed },
              );
          }
        });
    }
    const after = () => {
      if (version === drawVersion && waitingResult?.check === s) {
        const { show } = waitingResult;
        waitingResult = undefined;
        show();
        return;
      }
      if (game === s && version === drawVersion) {
        if (run && !branch && s.phase === "over") {
          if (
            previous &&
            !reduced
          )
            timer = window.setTimeout(() => {
              if (game === s) result(s);
            }, (expanded(mode)?1250:320) / data.prefs.speed);
          else result(s);
        } else if (recordingFinished && playback && frame === playback.events.length) {
          const finish = recordingFinished;
          recordingFinished = undefined;
          finish();
        } else if (playback && playing && !zone && !preview)
          timer = window.setTimeout(
            () => seek(frame + 1, true),
            (played ? 100 : 700) / rate,
          );
        else pending(s, !!played);
      }
    };
    if (previous && !undo && !guardDraft && !played?.shattered) feedback(previous, s);
    if (!animate) return after();
    void animate(tile, check)
      .catch((error) => console.error("Card animation failed", error))
      .finally(after);
  };
  const focused = !previous && document.activeElement instanceof HTMLElement &&
    root.contains(document.activeElement) ? document.activeElement.dataset.action : undefined;
  const lastPrompt = !previous && root.querySelector(".actionBox.resolving")?.textContent;
  const handScroll = root.querySelector(".handStrip")?.scrollLeft ?? 0;
  clearTimeout(timer);
  const moves = actor(s) === 0 && !discard ? visibleMoves(s) : [],
    overlay = dialog(s),
    focus = battleFocus(s, moves, selected, choices, pendingAttack);
  const phase =
    s.phase === "guard"
      ? "Guard"
      : s.phase === "drive" || s.phase === "damage"
        ? s.phase + " check"
        : s.phase + " phase";
  const values = comparison(s, focus),
    read = score(s, values, focus, !!guardDraft);
  const powerPanel =
    values && inspectingPower
      ? battleDetail(values, inspectingPower, focus)
      : "";
  const sixth = s.phase === "damage" && s.players[actor(s)].damage.length === 5;
  const timing = checkTiming(mode, sixth, speed);
  const reveal = s.check
    ? `<div class="reveal side${actor(s)} ${flipped ? "flipping" : ""} ${info(s.check).trigger??""}" style="--flip-ms:${timing.duration}ms;--hold-ms:${timing.delay}ms" role="status" aria-label="${names[actor(s)]} ${s.phase} check, ${info(s.check).name}"><div class="revealCard"><span class="back"></span>${tile(s.check)}</div><small>${info(s.check).trigger || "Normal"}<span>${sixth?"Sixth check":Math.max(0,(s.phase==="drive"?s.attack?.drive??1:s.attack?.damage??1)-1)+" left"}</span></small></div>`
    : "";
  const aux = playback
    ? inReplayVideo
      ? frame === playback.events.length
        ? `<div class="caption">${playback.result?.won ? "VICTORY" : "DEFEAT"} · ${esc(playback.result?.reason)}</div>`
        : ""
      : transport(s)
    : train &&
        !options &&
        !train.done &&
        s.phase !== "over" &&
        !zone &&
        (!overlay || train.guided)
      ? coach(s)
      : "";
  if (s.phase === "opening" || s.phase === "redraw") {
    root.innerHTML = `<div class="arena openingBoard">${branch && !options ? action("options", "Practice · Retry ↗", "practiceOpen") : ""}${zone === "Fight log" && !options ? panel(s) : overlay || (playback ? "<div class='opening'>" + s.players[0].hand.map((card) => tile(card)).join("") + "</div>" : "")}${aux}</div>`;
    resume();
    return;
  }
  root.innerHTML = `<div class="arena">
 ${!playback && !zone && !options && !overlay ? gear() : ""}
 ${!inReplayVideo && !zone && !options && !overlay ? action("inspectMode",inspectMode?"Cancel":"Inspect","readMode"+(inspectMode?" armed":""),"","Inspect a card · I") : ""}
 ${branch && !overlay && !zone ? action("options", "Practice · Retry ↗", "practiceBtn") : ""}<div class="turn">${s.exercise !== undefined ? "LAB · " : ""}${s.active ? names[1] + "’S" : "YOUR"} TURN &nbsp; ${s.turn}<strong>${phase}</strong></div>
 <div class="middle">${read}</div>
 ${[0, 1].map((i) => badge(s, i as Seat) + resources(s, i as Seat, moves) + formation(s, i as Seat, moves, focus)).join("")}
 <footer></footer>${hand(s, moves)}${reveal}${playback ? "" : controls(s, moves)}
 ${!overlay ? panel(s) : ""}${zoneButtons(s)}${overlay}${aux}${powerPanel}${challenge !== undefined && !overlay && !zone ? challengeNotice() : ""}${abilityNotice(s, overlay)}</div>`;
  const board=root.querySelector<HTMLElement>(".arena")!;
  const prompt=board.querySelector(".actionBox.resolving");
  if (prompt && lastPrompt && prompt.textContent === lastPrompt) prompt.setAttribute("aria-live","off");
  if (previous && !undo && !guardDraft && previous.phase !== s.phase && s.phase !== "over") {
    const label = board.querySelector<HTMLElement>(".turn")!;
    label.setAttribute("role","status");
    if (!reduced) label.animate([
      {filter:"brightness(1)",translate:"0"},
      {filter:"brightness(1.75)",translate:".5cqw 0",offset:.28},
      {filter:"brightness(1)",translate:"0"},
    ], {duration:450/speed});
  }
  if (!overlay && !zone && !playback && !actor(s) && (phantom || skillDraft || s.steps.length || s.check))
    board.classList.add("choosing");
  for(const item of board.querySelectorAll<HTMLElement>(".payable,.unit.target,.discardHand .handCard:not(:disabled)"))
    item.setAttribute("aria-pressed",String(item.matches(".paid,.pick,.chosen")));
  mountGuards(board, s);
  mountPersona(board,s,undo?undefined:previous,speed,reduced);
  if(played?.shattered && !reduced && s.winner!==undefined)
    board.querySelector('[data-action="unit:'+(1-s.winner)+':1"] .physical')?.classList.add("spentGlass");
  if(flipped && previous && !undo){
    const pulse=damagePulse(previous,s);
    if(pulse){
      const slot=board.querySelectorAll<HTMLElement>(".damage.side"+pulse.seat+" .damageItem")[pulse.index];
      slot?.classList.add("nextDamage");
      if(!reduced)slot?.animate([{scale:"1"},{scale:"1.23",backgroundColor:"#ed5060aa"},{scale:"1"}],
        {duration:440/speed,delay:timing.delay});
    }
  }
  picker?.restore(root);
  if (preview) board.querySelector<HTMLElement>('.readCard [data-action="close"]')?.focus({preventScroll:true});
  const strip = root.querySelector(".handStrip");
  if (strip) strip.scrollLeft = handScroll;
  if (focused && !overlay && !preview && !powerPanel && !zone)
    board.querySelector<HTMLElement>('[data-action="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
  if (powerPanel) {
    for (const child of root.querySelectorAll<HTMLElement>(".arena > *"))
      child.inert = !child.matches(".breakdown,.dismissPower");
    root
      .querySelector<HTMLElement>(".breakdown button")
      ?.focus({ preventScroll: true });
  } else if (overlay || zone)
    for (const child of root.querySelectorAll<HTMLElement>(".arena > *"))
      child.inert = !child.matches(
        overlay ? ".shade,.coach" : "aside,.edge,.mask",
      );
  const land = () =>
    resume(flipped && s.check ? flipCheck(actor(s),s,timing) : undefined);
  if (defer) defer(land);
  else land();
}
function inspect(s: State, key: string) {
  const [, i, index] = key.split(":");
  return key.startsWith("hand:")
    ? s.players[0].hand.find((c) => c.id === i)
    : (s.players[Number(i)].field[Number(index)] ?? undefined);
}
function beginDiscard(s: State, options: Move[]) {
  const first = options[0];
  if (!first) return;
  const p = s.players[0];
  let title: string;
  if (first.kind === "ride") {
    const next = p.ride.find(
      (c) => info(c).grade === info(p.field[1]!).grade + 1,
    )!;
    title = "Ride · G" + info(next).grade + " " + short(next);
  } else if (first.kind === "sentinel") {
    title = "Perfect guard · " + short(p.hand.find((c) => c.id === first.id)!);
  } else if (first.kind === "skill" && first.effect === "cycle") {
    title =
      short(p.field[first.slot]!) + " · " + mechanic("Rest") + " & discard 1";
  } else return;
  choices = [];
  selected = "";
  discard = { title, cost: first, draft: new DiscardDraft(s, options) };
}
function beginSkill(s: State, options: SkillMove[]) {
  skillMenu = [];
  if (!options.length) return;
  const first = options[0];
  if (options.some((m) => m.effect !== first.effect)) skillMenu = options;
  else if (!train && phantomAct(s, first)) {
    phantom = new PhantomDraft(s,first);
    selected = "";
  }
  else if (first.effect === "cycle") beginDiscard(s, options);
  else if (targetSide(first) !== undefined || first.payment.length)
    skillDraft = new SkillDraft(options);
  else choices = options;
}
function interact(key: string, owner?: Seat) {
  if(cancelScene){
    const live=liveLayer;
    // The pre-resolution board is still mounted. Its stale buttons must
    // neither submit again nor dismiss a block on a second tap.
    const allowed = live || /^(effectCard|buff|power):/.test(key) ||
      ["options","close","stopReplay","player","speed","video","prevFrame","nextFrame","zone:Fight log"].includes(key);
    if (sceneFrame && !allowed && key !== "finishScene") return;
    cancelScene();
    if (!allowed) return;
  }
  if (root.hasAttribute("aria-busy")) return;
  const [type, value, index] = key.split(":");
  const s = game;
  if (!s || root.classList.contains("menuRoot")) return;
  if (key === "close" && preview) {
    preview = undefined;
    render(s);
    const drawer = root.querySelector("aside");
    if (drawer) drawer.scrollTop = previewScroll;
    if (inspectReturn) root.querySelector<HTMLElement>('[data-action="' + CSS.escape(inspectReturn) + '"]')?.focus({preventScroll:true});
    inspectReturn = "";
    return;
  }
  if (key === "inspectMode" || inspectMode && key === "close") {
    inspectMode = !inspectMode;
    playing = false;
    render(s);
    return;
  }
  if (inspectMode && /^(unit|hand):/.test(key)) {
    inspectMode = false;
    inspectReturn = key;
    preview = inspect(s,key);
    return render(s);
  }
  inspectMode = false;
  if(type==="buff"||type==="effectCard"){
    playing=false;
    preview=type==="buff"?s.players[+value]?.field[+index]??undefined:sample(+value);
    return render(s);
  }
  if(key==="options"&&!playback&&!options)return openOptions(s);
  if(zone==="Fight log"&&type==="filterEvents"){turnOnly=!turnOnly;return render(s);}
  if(zone==="Fight log"&&type==="eventCard"){preview=sample(Number(value));return render(s);}
  if ((key === "clearCost" || key === "close") && paymentIds.length && !options && !preview && !zone && !inspectingPower) {
    paymentIds = [];
    if (picker) picker.selected = undefined;
    storeSession();
    return render(s);
  }
  if (extraInput(key, s)) return;
  if (inspectingPower) {
    const was = inspectingPower;
    inspectingPower = undefined;
    render(s);
    root
      .querySelector<HTMLElement>('[data-action="power:' + was + '"]')
      ?.focus({ preventScroll: true });
    return;
  }
  if (type === "power" && (value === "attack" || value === "defense")) {
    playing = false;
    inspectingPower = value;
    return render(s);
  }
  if (choices[0]?.kind === "strike" && !zone && !options && !preview) {
    if (key === "close" && !pendingAttack) {
      choices = [];
      return render(s);
    }
    if (
      ![
        "close",
        "do",
        "strikeNow",
        "zone",
        "toggleCoach",
        "retryStep",
        "newExample",
        "retry",
        "exitTraining",
      ].includes(type)
    )
      return;
  }
  if (
    type === "gallery" &&
    picker?.state === s &&
    !preview &&
    !options &&
    !playback &&
    !actor(s)
  ) {
    picker.scroll = root.querySelector(".pickGrid")?.scrollTop ?? 0;
    picker.focus = value;
    if (value === "confirm") {
      const move = picker.resolve(s);
      if (move) commit(s, move);
      return;
    }
    if (value === "detail") preview = picker.selected?.card;
    else if (value === "clear") {
      picker.grade = picker.search = "";
      picker.scroll = 0;
      picker.focus = String(picker.rows.indexOf(picker.selected!));
    } else if (picker.rows[+value])
      picker.selected =
        picker.rows[+value] === picker.selected
          ? undefined
          : picker.rows[+value];
    render(s);
    if (preview)
      root.querySelector<HTMLElement>('.dialog [data-action="close"]')?.focus();
    if (value === "clear")
      root
        .querySelector('.pickCard[aria-pressed="true"]')
        ?.scrollIntoView({ block: "nearest" });
    return;
  }
  if (phantom && !options && !preview && !zone && !["zone","buff","effectCard"].includes(type)) {
    if (key === "close") {
      if (phantom.route && phantom.routes.length > 1) phantom = new PhantomDraft(s, legal(s).find(m=>phantomAct(s,m))!);
      else resetUI();
    } else if (type==="phantom" && (value==="flip" || value==="copy")) phantom.choose(value);
    else if (key==="phantom:confirm") {
      const batch = phantom.prepare(s);
      if(batch) return commit(s,batch.events[0].move,true,batch);
    } else if (type==="pay") phantom.toggle("flip",+value);
    else if (type==="hand") phantom.toggle("copy",s.players[0].hand.findIndex(c=>c.id===value));
    else if (type==="unit" && value==="0") phantom.toggle("ally",+index);
    return render(s);
  }
  if (custom(key, s)) return;
  const moves = visibleMoves(s);
  if (type === "close") {
    if (preview && (isFieldZone(zone) || zone === "Fight log")) {
      preview = undefined;
      render(s);
      const drawer = root.querySelector("aside");
      if (drawer) drawer.scrollTop = previewScroll;
      return;
    }
    if (preview) preview = undefined;
    else if (zone) zone = "";
    else resetUI();
  } else if (type === "zone") {
    zoneOwner = owner ?? (isSlide(zone) && isSlide(value) ? zoneOwner : 0);
    zone = zone === value ? "" : value;
    if (!skillDraft && !reviewFieldPick(s) && zone !== "Fight log" && choices[0]?.kind !== "strike")
      selected = "";
  } else if (type === "owner" && isSlide(zone)) {
    const next = value === "1" ? 1 : 0;
    if (zoneOwner !== next) {
      zoneOwner = next;
      const drawer = root.querySelector("aside")!;
      drawer.innerHTML = zoneContent(s, zone);
      drawer.scrollTop = 0;
    }
    root
      .querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus({ preventScroll: true });
    return;
  } else if (
    (type === "removeGuard" || type === "clearGuards") &&
    guardDraft &&
    zone === "Guardians" &&
    s.phase === "guard" &&
    actor(s) === 0
  ) {
    discard = undefined;
    game =
      type === "clearGuards" ? guardDraft.clear() : guardDraft.remove(+value);
    if (!guardDraft.entries.length) {
      guardDraft = undefined;
      zone = "";
    }
    storeSession();
    return render(game, s, false, true);
  } else if (type === "rules") zone = "Rules";
  else if (type === "peek") {
    previewScroll = root.querySelector("aside")?.scrollTop ?? 0;
    const visible =
      zone === "Fight log"
        ? publicLogCards(s)
        : zone === "Guardians"
          ? guardianCards(s)
          : isFieldZone(zone) && Number(value) === zoneOwner
            ? zoneView(s, zoneOwner, zone).cards
            : [];
    preview = visible.find((c) => c?.id === index) ?? undefined;
  } else if (type === "swapCard") {
    if (!redraw.delete(value)) redraw.add(value);
    storeSession();
  } else if (type === "keepAll") return commit(s, { kind: "redraw", ids: [] });
  else if (type === "keep")
    return commit(s, { kind: "redraw", ids: [...redraw] });
  else if (type === "do" && choices[+value]) {
    const choice = choices[+value];
    if (choice.kind === "strike" && data.prefs.confirm) {
      pendingAttack = choice;
      return render(s);
    }
    if (choice.kind !== "sentinel") return commit(s, choice);
    beginDiscard(
      s,
      moves.filter((m) => m.kind === "sentinel" && m.id === choice.id),
    );
  } else if (s.phase !== "over" && actor(s) === 0 && s.phase !== "redraw") {
    if (strideDraft) {
      if (type === "hand") strideDraft.toggle(value);
      if (type === "confirmStride" && strideDraft.confirmed)
        return commit(s, strideDraft.confirmed);
      return render(s);
    }
    if (type === "first" && s.phase === "opening")
      return commit(s, { kind: "first", seat: +value as Seat });
    if (type === "trigger") {
      if (
        value === "drawTrigger" &&
        legal(s).some((m) => m.kind === "drawTrigger")
      )
        return commit(s, { kind: "drawTrigger" });
      triggerMode = value as Move["kind"];
      return render(s);
    }
    if (type === "skip" && moves.some((m) => m.kind === "skip"))
      return commit(s, { kind: "skip" });
    if (type === "pick")
      return commit(
        s,
        index
          ? { kind: "pick", value: +value, copy: index }
          : { kind: "pick", value: +value },
      );
    if (type === "dropSkill") {
      const opt = skillMenu.filter((m) => m.target === +value);
      beginSkill(s, opt);
      return render(s);
    }
    if (type === "revive") {
      skillMenu = moves.filter(
        (m): m is SkillMove => m.kind === "skill" && m.slot === -2,
      );
      return render(s);
    }
    if (type === "exchange")
      beginSkill(
        s,
        moves.filter(
          (m): m is SkillMove =>
            m.kind === "skill" &&
            m.slot === -1 &&
            selected === "hand:" + s.players[0].hand[m.target]?.id,
        ),
      );
    if (s.steps.length && !skillDraft) {
      if (type === "resolve")
        beginSkill(
          s,
          moves.filter((m): m is SkillMove => m.kind === "skill"),
        );
      if (type === "unit") {
        const step = stepTarget(s, moves, +value as Seat, +index);
        if (step && reviewFieldPick(s)) selected = selected===key ? "" : key;
        else if (step) return commit(s, step);
      }
      if (type==="clearTarget") selected="";
      if (type==="applyTarget" && reviewFieldPick(s) && selected.startsWith("unit:")) {
        const [,side,slot]=selected.split(":");
        const move=stepTarget(s,moves,+side as Seat,+slot);
        if(move) return commit(s,move);
      }
      return render(s);
    }
    if (discard) {
      if (type === "hand") discard.draft.toggle(value);
      if (type === "confirmDiscard" && discard.draft.confirmed)
        return commit(s, discard.draft.confirmed);
      return render(s);
    }
    const i = Number(selected.slice(-1));
    if (type === "unit") {
      const target = fieldChoice(moves, +value as Seat, +index);
      if (target) return commit(s, target);
    }
    if (!skillDraft && (s.phase === "drive" || s.phase === "damage")) {
      const heal = moves.find((m) => m.kind === "heal" && m.slot === +value);
      if (type === "heal" && heal) return commit(s, heal);
      return;
    }
    if (skillDraft) {
      if (type === "unit" && skillDraft.accepts(+value as Seat, +index))
        skillDraft.target = skillDraft.target === +index ? undefined : +index;
      if (type === "pay") skillDraft.togglePayment(+value);
      if (type === "confirmSkill" && skillDraft.confirmed)
        return commit(s, skillDraft.confirmed);
      return render(s);
    }
    if (type === "activate")
      beginSkill(
        s,
        skillMenu.filter((m) => m.effect === value),
      );
    if (type === "special") {
      if (s.phase === "stride") strideDraft = new StrideDraft(moves);
      else choices = moves.filter(isExerciseMove);
    }
    if (type === "advance") {
      const m = moves.find((v) =>
        ["main", "battle", "end", "pass"].includes(v.kind),
      );
      if (m) return commit(s, m);
    }
    if (type === "detail") preview = inspect(s, selected);
    if (type === "handAll") zone = "Hand";
    if (type === "rides")
      beginDiscard(
        s,
        moves.filter((m) => m.kind === "ride"),
      );
    if (type === "fromHand")
      choices = moves.filter(
        (m) => m.kind === "handRide" && selected === "hand:" + m.id,
      );
    if (type === "swap")
      choices = moves.filter((m) => m.kind === "swap" && m.slot === i % 3);
    if (type === "skill")
      beginSkill(
        s,
        moves.filter((m): m is SkillMove => m.kind === "skill" && m.slot === i),
      );
    if (type === "defend") {
      const guards = moves.filter(
        (m) =>
          m.kind === "guard" ||
          m.kind === "sentinel" ||
          m.kind === "blitz" ||
          m.kind === "gGuard",
      );
      if (selected.startsWith("hand:")) {
        beginDiscard(
          s,
          guards.filter(
            (m) => m.kind === "sentinel" && selected === "hand:" + m.id,
          ),
        );
      } else {
        // Show each Sentinel once. Its cost is selected from the hand on the field.
        const seen = new Set<string>();
        choices = guards.filter((m) => {
          if (m.kind !== "sentinel") return true;
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          return true;
        });
      }
    }
    if (
      type === "hand" &&
      s.phase === "guard" &&
      moves.some((m) => m.kind === "guard" && m.id === value)
    ) {
      const sentinel = moves.find(
        (m) => (m.kind === "sentinel" || m.kind === "gGuard") && m.id === value,
      );
      if (!sentinel) return commit(s, { kind: "guard", id: value });
      choices = [
        ...(sentinel.kind === "gGuard"
          ? moves.filter((m) => m.kind === "gGuard" && m.id === value)
          : [sentinel]),
        { kind: "guard", id: value },
      ];
      return render(s);
    }
    if (type === "hand" && s.phase === "guard") {
      const special = moves.find(
        (m) => (m.kind === "blitz" || m.kind === "gGuard") && m.id === value,
      );
      if (special) {
        choices = [special];
        return render(s);
      }
    }
    if (type === "hand" || type === "unit") {
      zone = "";
      if (type === "unit")
        choices = moves.filter(
          (m) =>
            (m.kind === "deploy" &&
              value === "0" &&
              m.slot === +index &&
              selected === "hand:" + m.id) ||
            (m.kind === "strike" &&
              value === "1" &&
              m.to === +index &&
              selected === "unit:0:" + m.from),
        );
      if (!choices.length) {
        if (key === selected || (type === "unit" && value === "1"))
          preview = inspect(s, key);
        else selected = inspect(s, key) ? key : "";
      }
    }
  }
  render(s);
}
root.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  if (
    !game ||
    picker?.state !== game ||
    !["choiceSearch", "choiceGrade"].includes(input.id)
  )
    return;
  if (input.id === "choiceSearch") picker.search = input.value;
  else picker.grade = input.value;
  picker.scroll = 0;
  const template = document.createElement("template");
  template.innerHTML = picker.html();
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
    if (event.detail>1 && game === committedBoard && performance.now()<commitUntil &&
      !/^(options|zone|inspectMode|buff|power|close)/.test(id)) return;
    const previous = game;
    interact(id, owner === "1" ? 1 : owner === "0" ? 0 : undefined);
    if (game && previous !== game) {
      committedBoard=game;
      commitUntil=performance.now()+310;
    }
    if (run && game === previous && !options && actor(game!) === 0)
      storeSession();
  }
});
window.addEventListener("keydown", (e) => {
  if (root.classList.contains("menuRoot")) return;
  if (e.key.toLowerCase()==="i" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat &&
      !cancelScene && !root.hasAttribute("aria-busy") && root.querySelector(".readMode")) {
    const key = (e.target as HTMLElement)?.dataset?.action;
    if (key && /^(unit|hand):/.test(key)) {
      inspectMode = true;
      playing = false;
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
    if (run && !options) storeSession();
  }
  if (
    e.target instanceof Element &&
    e.target.matches('.zoneTabs [role="tab"]')
  ) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      interact("owner:" + other(zoneOwner));
    }
  }
});
root.addEventListener("change", (e) => {
  const el = e.target as HTMLInputElement;
  if (playback && el.id === "scrub") {
    playing = false;
    seek(+el.value);
  }
});
window.addEventListener("pagehide", storeSession);
window.addEventListener("keydown", (e) => {
  if (
    e.repeat ||
    !game ||
    options ||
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
let challenge: number | undefined,
  showHint = false;
let branch: { source: Run; frame: number } | undefined;
let paymentIds: string[] = [];
let pendingMove: Move | undefined,
  assisting = false,
  reviewOpen = false,
  momentType = "Key";
function challengeAt(index: number) {
  resetMatch();
  identity();
  challenge = index;
  game = challenges[index].setup();
  render(game);
}
function challengeNotice() {
  const c = challenges[challenge!];
  return action("hint", esc(c.name) + " · Hint", "challengeNote");
}
function remaining(c: Card) {
  if (!game) return "";
  const p = game.players.find((p) => p.field.some((u) => u?.id === c.id));
  if (!p) return "";
  return skillsFor(c,!!p.roundTwo,!!p.approvedSet,!!p.personaSet,!!p.supportSet,!!p.chainSet).filter((a) => a.limit === "copy-turn")
    .map(
      (a) =>
        "<small>" +
        a.timing +
        " · " +
        (p.usedSkills?.includes(skillUsageKey(c,a)) ? 0 : 1) +
        " use left this turn</small>",
    )
    .join("");
}
function caution(s: State, m: Move) {
  const p = data.prefs,
    h = s.players[0],
    e = s.steps[0];
  if (
    m.kind === "pick" &&
    e?.kind === "effect" &&
    ["flip", "vent", "discard", "sacrifice", "handSoul"].includes(e.mode)
  ) {
    const c =
      e.mode === "flip"
        ? h.damage[m.value]
        : e.mode === "vent"
          ? h.soul[m.value]
          : e.mode === "sacrifice"
            ? h.field[m.value]
            : h.hand[m.value];
    return (
      stepTitle(e) +
      " · " +
      (c ? info(c).name : "Selected card") +
      (e.remaining > 1 ? " · " + e.remaining + " left" : "") +
      (c && e.mode === "discard" && info(c).sentinel && p.warnDiscard
        ? " · Sentinel"
        : "")
    );
  }
  if (
    p.warnRide &&
    m.kind === "main" &&
    legal(s).some((x) => x.kind === "ride" || x.kind === "handRide")
  )
    return "Skip your available ride?";
  if (
    p.warnAttack &&
    m.kind === "end" &&
    legal(s).some((x) => x.kind === "strike")
  )
    return "End with attacks available?";
  if (p.warnReplace && m.kind === "deploy" && h.field[m.slot])
    return "Replace " + info(h.field[m.slot]!).name + "?";
  if (p.warnDiscard) {
    const ids =
      m.kind === "sentinel"
        ? [m.discard]
        : m.kind === "ride"
          ? [m.id]
          : m.kind === "skill" && m.effect === "cycle"
            ? [h.hand[m.target]?.id]
            : m.kind === "stride"
              ? m.discard
              : [];
    if (h.hand.some((c) => ids.includes(c.id) && info(c).sentinel))
      return "Discard a Sentinel?";
  }
  if (p.warnLethal && m.kind === "pass" && s.attack?.to === 1) {
    const c = compareBattle(s);
    if (
      !c.blocked &&
      c.attack + rules.trigger * s.attack.drive >= c.defense &&
      h.damage.length + c.critical + s.attack.drive >= 6
    )
      return "This attack could deal lethal damage. Finish guarding?";
  }
  return "";
}
function abilityNotice(s: State, overlay: string) {
  const step = s.steps[0];
  if (
    overlay ||
    zone ||
    playback ||
    step?.kind !== "effect" ||
    actor(s) ||
    challenge !== undefined ||
    ["flip", "counter"].includes(step.mode)
  )
    return "";
  // The decision footer already carries the source, instruction and count.
  if (s.steps.length === 1) return "";
  const src = step.identity?.card ?? step.source ?? step.sequence?.card;
  const count = step.identity?.initial ?? step.remaining;
  return (
    '<div class="skillNote">' +
    (src ? portrait(src, 0, "", "library") : "") +
    "<div><b>" +
    esc(step.identity?.timing ?? "Skill") +
    " · " +
    esc(step.mode) +
    "</b><br>" +
    "Step " +
    Math.max(1, count - step.remaining + 1) +
    " / " +
    count +
    (s.steps.length > 1 ? " · " + (s.steps.length - 1) + " waiting" : "") +
    "</div></div>"
  );
}
function reviewPanel(r: Run, s: State) {
  const list = r.events
    .map((e, i) => {
      const m = e.move.kind;
      const match =
        momentType === "All" ||
        (momentType === "Bookmarks" && r.bookmarks?.includes(i)) ||
        (momentType === "Turns" && e.turn !== r.events[i - 1]?.turn) ||
        (momentType === "Battles" && m === "strike") ||
        (momentType === "Checks" && m === "reveal") ||
        (momentType === "Skills" && ["skill", "pick"].includes(m)) ||
        (momentType === "Key" &&
          ["strike", "skill", "pick", "reveal", "ride", "handRide"].includes(
            m,
          ));
      if (!match) return "";
      return action(
        "jump:" + i,
        (r.bookmarks?.includes(i) ? "★ " : "") +
          (i + 1) +
          " · " +
          esc(moment(r, i)),
        i === frame ? "primary" : "quiet",
      );
    })
    .join("");
  return pane(
    "Review decisions",
    '<div class="momentTabs">' +
      ["Key", "All", "Turns", "Battles", "Checks", "Skills", "Bookmarks"]
        .map((k) =>
          action("mom:" + k, k, momentType === k ? "primary" : "quiet"),
        )
        .join("") +
      '</div><div class="momentList">' +
      (list || "No matching decisions") +
      "</div>" +
      action("close", "Back", "quiet") +
      (frame < r.events.length
        ? action(
            "mark",
            r.bookmarks?.includes(frame) ? "★ Remove" : "☆ Bookmark",
            "quiet",
          )
        : "") +
      (canTakeOver(s)
        ? action("branch", "Play from here", "primary")
        : "<p>Jump to your decision to take over.</p>"),
  );
}
function extraDialog(s: State) {
  if (showHint && challenge !== undefined)
    return pane(
      esc(challenges[challenge].name),
      "<p>" +
        esc(challenges[challenge].objective) +
        "</p><p>" +
        esc(challenges[challenge].hint) +
        "</p>" +
        action("hint", "Back", "primary") +
        action("retryChallenge", "Restart", "quiet") +
        action("leaveChallenge", "Exit", "quiet"),
    );
  if (pendingMove)
    return (
      '<div class="shade confirmShade"><section class="dialog"><p>' +
      esc(caution(s, pendingMove)) +
      "</p>" +
      action("changeMind", "Change", "quiet") +
      action("acceptMove", "Confirm", "primary") +
      "</section></div>"
    );
  if (assisting) {
    const base = guardDraft?.base ?? s;
    const plans = suggestGuards(base);
    return pane(
      "Guard suggestions",
      "<p>Replace your draft. " + base.attack!.drive + " checks left. Counts assume Power triggers only.</p>" +
        '<div class="momentList">' +
        (plans
          .map((p, i) =>
            action(
              "fill:" + i,
              p.label +
                " · " +
                p.count +
                (p.count === 1 ? " card" : " cards") +
                (p.shield ? " · +" + p.shield + "K shield" : "") +
                " · " + p.defense + "K defense<br><small>" + esc(p.cost) + "</small>",
              "quiet",
            ),
          )
          .join("") || "No stronger legal guard available.") +
        "</div>" +
        action("close", "Back", "quiet"),
    );
  }
  if (playback && reviewOpen) return reviewPanel(playback, s);
  if (branch && run?.result)
    return pane(
      "Practice result",
      "<p>Recorded · " +
        (branch.source.result?.won ? "Victory" : "Defeat") +
        " in " +
        branch.source.result?.turn +
        " turns<br>Practice · " +
        (run.result.won ? "Victory" : "Defeat") +
        " in " +
        run.result.turn +
        " turns</p>" +
        action("retryBranch", "Retry decision", "primary") +
        action("returnReplay", "Original replay", "quiet"),
    );
  if (challenge !== undefined) {
    const c = challenges[challenge],
      status = c.evaluate(s);
    if (status !== "play") {
      const n = status === "won" ? 1 + Number(c.bonus(s)) : 0;
      if (n) saveStars(challenge, n);
      return pane(
        status === "won" ? "Complete · " + "★".repeat(n) : "Try again",
        "<p>" +
          esc(c.objective) +
          "</p>" +
          action("retryChallenge", "Restart", "primary") +
          action("leaveChallenge", "Challenges", "quiet"),
      );
    }
  }
  return "";
}
function extraInput(key: string, s: State) {
  const [op, arg] = key.split(":");
  if (pendingMove) {
    const m = pendingMove;
    pendingMove = undefined;
    if (op === "acceptMove") commit(s, m, true);
    else {
      storeSession();
      render(s);
    }
    return true;
  }
  if (
    !train &&
    !playback &&
    !options &&
    !actor(s) &&
    (op === "stageDamage" ||
      op === "payAll" ||
      (op === "gallery" &&
        !preview &&
        picker?.state === s &&
        (arg === "confirm" || /^\d+$/.test(arg))))
  ) {
    const batch = payment(s);
    if (batch) {
      if (op === "payAll" || arg === "confirm") {
        const paid = preparePayment(s, paymentIds);
        if (paid) commit(s, paid.events[0].move, true, paid);
        return true;
      }
      const row = picker?.rows[+arg];
      const id = op === "stageDamage" ? batch.zone[+arg]?.id : row?.card.id;
      if (!id || !batch.choices.includes(id)) return true;
      if (picker && row) {
        picker.selected = row;
        picker.scroll = root.querySelector(".pickGrid")?.scrollTop ?? 0;
        picker.focus = arg;
      }
      if (paymentIds.includes(id))
        paymentIds = paymentIds.filter((x) => x !== id);
      else if (paymentIds.length < batch.count) paymentIds.push(id);
      storeSession();
      render(s);
      return true;
    }
  }
  if (op === "source") {
    const card =
      publicLogCards(s).find((c) => c.id === key.slice(7)) ??
      s.players[0].hand.find((c) => c.id === key.slice(7));
    if (card) {
      inspectingPower = undefined;
      preview = card;
      render(s);
    } else {
      inspectingPower = undefined;
      zone = "Fight log";
      render(s);
    }
    return true;
  }
  if (
    (op === "assist" && !actor(s) && s.phase === "guard" && !s.steps.length) ||
    assisting
  ) {
    if (op === "assist") assisting = true;
    else if (op === "fill") {
      const base = guardDraft?.base ?? s,
        plan = suggestGuards(base)[+arg];
      if (plan) {
        resetUI();
        guardDraft ??= new GuardDraft(base);
        const first = plan.moves[0];
        if (first.kind === "sentinel") {
          game = guardDraft.clear();
          beginDiscard(
            game,
            legal(game).filter(
              (m) => m.kind === "sentinel" && m.id === first.id,
            ),
          );
        } else game = guardDraft.replace(plan.moves);
        storeSession();
      }
    } else assisting = false;
    render(game!);
    return true;
  }
  if (challenge !== undefined) {
    if (key === "hint" || (showHint && op === "close")) {
      showHint = !showHint;
      render(s);
      return true;
    }
    if (key === "retryChallenge") {
      challengeAt(challenge);
      return true;
    }
    if (key === "leaveChallenge") {
      resetMatch();
      exitBoard("Challenges");
      return true;
    }
    if (challenges[challenge].evaluate(s) !== "play") return true;
  }
  if (branch && op === "returnReplay") {
    const b = branch;
    replay(b.source);
    seek(b.frame);
    return true;
  }
  if (
    (branch && op === "retryBranch") ||
    (playback && op === "branch" && canTakeOver(s))
  ) {
    const b = branch ?? { source: playback!, frame };
    const r = branchAt(b.source, b.frame);
    launch(r, b);
    return true;
  }
  if (playback) {
    if (op === "moments") {
      playing = false;
      reviewOpen = true;
    } else if (op === "mom") momentType = arg;
    else if (op === "mark") {
      const bookmarks = new Set(playback.bookmarks);
      if (bookmarks.has(frame)) bookmarks.delete(frame);
      else bookmarks.add(frame);
      playback.bookmarks = [...bookmarks];
      save();
    } else if (op === "close" && reviewOpen) reviewOpen = false;
    else return false;
    render(s);
    return true;
  }
  return false;
}
function feedback(old: State, s: State) {
  if (
    !playback &&
    (s.phase === "over" ||
      s.players.some((p, i) => p.damage.length > old.players[i].damage.length))
  )
    sound(s.phase === "over" ? 190 : 320);
  if(presentation()==="Reduced Motion")return;
  const duration = 360 / (playback ? rate : data.prefs.speed);
  const pulse = (seat: number, slot: number, color: string) => {
    root
      .querySelector('[data-action="unit:' + seat + ":" + slot + '"]')
      ?.animate(
        [
          { filter: "brightness(1.6) drop-shadow(0 0 9px " + color + ")" },
          { filter: "none" },
        ],
        { duration },
      );
  };
  if (s.attack && !old.attack&&!expanded(presentation())) {
    pulse(s.active, s.attack.from, "gold");
    pulse(1 - s.active, s.attack.to, "red");
    if (s.attack.boost) pulse(s.active, s.attack.from + 3, "cyan");
  }
  s.players.forEach((p, i) => {
    old.players[i].field.forEach((u, j) => {
      if (u && !p.field[j]) pulse(i, j, "#ff6355");
    });
    if (
      p.damage.length > old.players[i].damage.length ||
      (s.phase === "over" && s.winner !== i)
    ) {
      pulse(i, 1, "#ff5555");
      if (data.prefs.shake)
        root
          .querySelector(".middle")
          ?.animate(
            [
              { translate: "-4px 0" },
              { translate: "4px 0" },
              { translate: "0 0" },
            ],
            { duration },
          );
    }
  });
}
bindDrags(root,()=>game&&!cancelScene&&!options&&!playback&&!zone&&!preview&&!discard&&!phantom&&!skillDraft&&!strideDraft&&!game.steps.length&&!actor(game)&&!root.querySelector(".shade")?game:undefined,
 key=>{if(key.startsWith("hand:"))selected="";interact(key);},()=>{ignoreClick=performance.now()+180;});
let committedBoard: State | undefined, commitUntil=0;
let hold = 0,
  ignoreClick = 0;
root.addEventListener("pointerdown",()=>{
  if(liveLayer)cancelScene?.();
},true);
root.addEventListener("pointerdown", (e) => {
  clearTimeout(hold);
  const s = game,
    key = (e.target as Element).closest<HTMLElement>("[data-action]")?.dataset
      .action;
  if (
    !s ||
    !key ||
    !/^(unit|hand|peek|gallery):/.test(key) ||
    options ||
    cancelScene || root.hasAttribute("aria-busy")
  )
    return;
  const card = key.startsWith("peek:")
    ? publicLogCards(s).find((c) => c.id === key.split(":").slice(2).join(":"))
    : key.startsWith("gallery:")
      ? picker?.rows[Number(key.split(":")[1])]?.card
      : inspect(s, key);
  if (card)
    hold = window.setTimeout(() => {
      if (game !== s) return;
      playing = false;
      inspectMode = false;
      inspectReturn = key;
      preview = card;
      ignoreClick = performance.now() + 600;
      render(s);
    }, 460);
});
for (const type of ["pointerup", "pointercancel", "pointermove", "scroll"])
  root.addEventListener(type, () => clearTimeout(hold), true);
root.addEventListener("contextmenu", (e) => {
  if (preview) e.preventDefault();
});
root.addEventListener(
  "click",
  (e) => {
    if (
      performance.now() < ignoreClick &&
      !(e.target as Element).closest(".dialog")
    ) {
      ignoreClick = 0;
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
          recordingFinished = finished;
          playing = true;
          rate = speed;
          seek(0);
        },
        progress: () => recording.events.length ? frame / recording.events.length : 1,
      }, signal, progress);
    } finally {
      recordingFinished = undefined;
      resetMatch();
    }
  });
} else {
  mount({ launch, replay, online:findMatch, training: trainAt, challenge: challengeAt });
}
