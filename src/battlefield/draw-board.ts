import { type State, power, actor, names, type Seat } from "../game";
import { type Played, mountGuards, mountPersona } from "../presentation";
import { ui } from "./state";
import { presentation, action, badge } from "./markup";
import { prepareMovement } from "../card-motion";
import { root, data } from "../hub";
import { travelRate, expanded, checkTiming } from "../cinema";
import { prepareSkillCues } from "../skill-motion";
import { receipt, gear } from "./online";
import { showChanges, battleFocus, comparison, score, battleDetail } from "../combat-ui";
import { result } from "./lifecycle";
import { seek, transport } from "./replay";
import { pending } from "./commit";
import { feedback, coach, challengeNotice, abilityNotice } from "./notices";
import { tile, escapeText as esc } from "../visuals";
import { visibleMoves, controls } from "./controls";
import { dialog } from "./dialogs";
import { info } from "../cards";
import { inReplayVideo } from "../replay-video";
import { panel } from "./drawers";
import { resources, formation, hand, zoneButtons } from "./board";
import { damagePulse } from "../persona-feedback";
import { flipCheck } from "./check-flip";

export function drawBoard(
  s: State,
  previous?: State,
  flipped = false,
  undo = false,
  played?: Played,
  defer?: (land: () => void) => void,
) {
  const version = ui.drawVersion;
  const mode=presentation();
  const animate =
    previous &&
    !undo &&
    !ui.guardDraft &&
    !document.hidden &&
    prepareMovement(
      root,
      previous,
      s,
      played?.owned,
      travelRate(mode,ui.playback ? ui.rate : data.prefs.speed),
      expanded(mode)?95:28,
      ui.burst,
    );
  const speed = ui.playback ? ui.rate : data.prefs.speed;
  const reduced=mode==="Reduced Motion";
  const showSkills =
    !undo &&
    !ui.options &&
    !ui.preview &&
    !ui.zone &&
    !(ui.guardDraft && s.phase === "guard") &&
    (previous || (ui.game === s && !ui.playback))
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
    if (!ui.playback && ((!undo && ui.burst.length) || ui.staleDraft)) receipt();
    for (const node of continuing) {
      const [seat, slot] = node.dataset.slot!.split("-").map(Number);
      if (s.players[seat].field[slot]?.id === node.dataset.unit)
        root.querySelector(".arena")?.append(node);
    }
    if (previous && !undo && !ui.guardDraft&&!played?.status)
      showChanges(root, previous, s, speed, reduced, played?.power);
    if (
      previous &&
      previous.turn === s.turn &&
      !undo &&
      !reduced &&
      !played?.power &&
      !ui.guardDraft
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
                '[data-action="unit:' + side + ":" + i + '"] .framePower',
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
      if (version === ui.drawVersion && ui.waitingResult?.check === s) {
        const { show } = ui.waitingResult;
        ui.waitingResult = undefined;
        show();
        return;
      }
      if (ui.game === s && version === ui.drawVersion) {
        if (ui.run && !ui.branch && s.phase === "over") {
          if (
            previous &&
            !reduced
          )
            ui.timer = window.setTimeout(() => {
              if (ui.game === s) result(s);
            }, (expanded(mode)?1250:320) / data.prefs.speed);
          else result(s);
        } else if (ui.recordingFinished && ui.playback && ui.frame === ui.playback.events.length) {
          const finish = ui.recordingFinished;
          ui.recordingFinished = undefined;
          finish();
        } else if (ui.playback && ui.playing && !ui.zone && !ui.preview)
          ui.timer = window.setTimeout(
            () => seek(ui.frame + 1, true),
            (played ? 100 : 700) / ui.rate,
          );
        else pending(s, !!played);
      }
    };
    if (previous && !undo && !ui.guardDraft && !played?.shattered) feedback(previous, s);
    if (!animate) return after();
    void animate(tile, check)
      .catch((error) => console.error("Card animation failed", error))
      .finally(after);
  };
  const focused = !previous && document.activeElement instanceof HTMLElement &&
    root.contains(document.activeElement) ? document.activeElement.dataset.action : undefined;
  const lastPrompt = !previous && root.querySelector(".actionBox.resolving")?.textContent;
  const handScroll = root.querySelector(".handStrip")?.scrollLeft ?? 0;
  clearTimeout(ui.timer);
  const moves = actor(s) === 0 && !ui.discard ? visibleMoves(s) : [],
    overlay = dialog(s),
    focus = battleFocus(s, moves, ui.selected, ui.choices, ui.pendingAttack);
  const phase =
    s.phase === "guard"
      ? "Guard"
      : s.phase === "drive" || s.phase === "damage"
        ? s.phase + " check"
        : s.phase + " phase";
  const values = comparison(s, focus),
    read = score(s, values, focus, !!ui.guardDraft);
  const powerPanel =
    values && ui.inspectingPower
      ? battleDetail(values, ui.inspectingPower, focus)
      : "";
  const sixth = s.phase === "damage" && s.players[actor(s)].damage.length === 5;
  const timing = checkTiming(mode, sixth, speed);
  const reveal = s.check
    ? `<div class="reveal side${actor(s)} ${flipped ? "flipping" : ""} ${info(s.check).trigger??""}" style="--flip-ms:${timing.duration}ms;--hold-ms:${timing.delay}ms" role="status" aria-label="${names[actor(s)]} ${s.phase} check, ${info(s.check).name}"><div class="revealCard"><span class="back"></span>${tile(s.check)}</div><small>${info(s.check).trigger || "Normal"}<span>${sixth?"Sixth check":Math.max(0,(s.phase==="drive"?s.attack?.drive??1:s.attack?.damage??1)-1)+" left"}</span></small></div>`
    : "";
  const aux = ui.playback
    ? inReplayVideo
      ? ui.frame === ui.playback.events.length
        ? `<div class="caption">${ui.playback.result?.won ? "VICTORY" : "DEFEAT"} · ${esc(ui.playback.result?.reason)}</div>`
        : ""
      : transport(s)
    : ui.train &&
        !ui.options &&
        !ui.train.done &&
        s.phase !== "over" &&
        !ui.zone &&
        (!overlay || ui.train.guided)
      ? coach(s)
      : "";
  if (s.phase === "opening" || s.phase === "redraw") {
    root.innerHTML = `<div class="arena celestial openingBoard">${ui.branch && !ui.options ? action("options", "Practice · Retry ↗", "practiceOpen") : ""}${ui.zone === "Fight log" && !ui.options ? panel(s) : overlay || (ui.playback ? "<div class='opening'>" + s.players[0].hand.map((card) => tile(card)).join("") + "</div>" : "")}${aux}</div>`;
    resume();
    return;
  }
  root.innerHTML = `<div class="arena celestial">
 ${!ui.playback && !ui.zone && !ui.options && !overlay ? gear() : ""}
 ${!inReplayVideo && !ui.zone && !ui.options && !overlay ? action("inspectMode",ui.inspectMode ? "Cancel" : "Inspect","readMode"+(ui.inspectMode?" armed":""),"","Inspect a card · I") : ""}
 ${ui.branch && !overlay && !ui.zone ? action("options", "Practice · Retry ↗", "practiceBtn") : ""}<div class="turn"><span>${s.exercise !== undefined ? "LAB · " : ""}${s.active ? names[1] + "’S" : "YOUR"} TURN &nbsp; ${s.turn}</span><strong>${phase}</strong></div>
 <div class="middle">${read}</div>
 ${[0, 1].map((i) => badge(s, i as Seat) + resources(s, i as Seat, moves) + formation(s, i as Seat, moves, focus)).join("")}
 <footer></footer>${hand(s, moves)}${reveal}${ui.playback ? "" : controls(s, moves)}
 ${!overlay ? panel(s) : ""}${zoneButtons(s)}${overlay}${aux}${powerPanel}${ui.challenge !== undefined && !overlay && !ui.zone ? challengeNotice() : ""}${abilityNotice(s, overlay)}</div>`;
  const board=root.querySelector<HTMLElement>(".arena")!;
  const prompt=board.querySelector(".actionBox.resolving");
  if (prompt && lastPrompt && prompt.textContent === lastPrompt) prompt.setAttribute("aria-live","off");
  if (previous && !undo && !ui.guardDraft && previous.phase !== s.phase && s.phase !== "over") {
    const label = board.querySelector<HTMLElement>(".turn")!;
    label.setAttribute("role","status");
    if (!reduced) label.animate([
      {filter:"brightness(1)",translate:"0"},
      {filter:"brightness(1.75)",translate:".5cqw 0",offset:.28},
      {filter:"brightness(1)",translate:"0"},
    ], {duration:450/speed});
  }
  if (!overlay && !ui.zone && !ui.playback && !actor(s) && (ui.phantom || ui.skillDraft || s.steps.length || s.check))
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
  ui.picker?.restore(root);
  if (ui.preview) board.querySelector<HTMLElement>('.readCard [data-action="close"]')?.focus({preventScroll:true});
  const strip = root.querySelector(".handStrip");
  if (strip) strip.scrollLeft = handScroll;
  if (focused && !overlay && !ui.preview && !powerPanel && !ui.zone)
    board.querySelector<HTMLElement>('[data-action="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
  if (powerPanel) {
    for (const child of root.querySelectorAll<HTMLElement>(".arena > *"))
      child.inert = !child.matches(".breakdown,.dismissPower");
    root
      .querySelector<HTMLElement>(".breakdown button")
      ?.focus({ preventScroll: true });
  } else if (overlay || ui.zone)
    for (const child of root.querySelectorAll<HTMLElement>(".arena > *"))
      child.inert = !child.matches(
        overlay ? ".shade,.coach" : "aside,.edge,.mask",
      );
  const land = () =>
    resume(flipped && s.check ? flipCheck(actor(s),s,timing) : undefined);
  if (defer) defer(land);
  else land();
}
