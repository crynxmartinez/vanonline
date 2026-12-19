import { type Move, type Seat, legal, type SkillMove } from "../../game";
import { ui } from "../state";
import { commit } from "../commit";
import { stepTarget, reviewFieldPick } from "../dialogs";
import { fieldChoice } from "../../match";
import { Click } from "../interact";
import { menuInput, guardHandInput, selectInput } from "./turn-actions";
import { render } from "../render";
import { beginSkill } from "../selection";

/**
 * The acting player's own turn input, tried in rules order.
 * Returns true when handled without needing the caller's final render.
 */
export function turnInput(c: Click, moves: Move[]): boolean {
  if (ui.strideDraft) return strideInput(c);
  if (quickMoveInput(c, moves)) return true;
  if (c.s.steps.length && !ui.skillDraft) return stepInput(c, moves);
  if (ui.discard) return discardInput(c);
  if (fieldInput(c, moves)) return true;
  if (ui.skillDraft) return skillDraftInput(c);
  if (menuInput(c, moves)) return true;
  if (guardHandInput(c, moves)) return true;
  selectInput(c, moves);
  return false;
}

/** Stride: toggle hand cards and confirm. */
export function strideInput({ type, value, s }: Click): boolean {
  const draft = ui.strideDraft!;
  if (type === "hand") draft.toggle(value);
  if (type === "confirmStride" && draft.confirmed) {
    commit(s, draft.confirmed);
    return true;
  }
  render(s);
  return true;
}

/** Single-tap moves: first player, triggers, skip, picks, Drop skills and exchanges. */
export function quickMoveInput({ type, value, index, s }: Click, moves: Move[]): boolean {
  if (type === "first" && s.phase === "opening") {
    commit(s, { kind: "first", seat: +value as Seat });
    return true;
  }
  if (type === "trigger") {
    if (
      value === "drawTrigger" &&
      legal(s).some((m) => m.kind === "drawTrigger")
    ) {
      commit(s, { kind: "drawTrigger" });
      return true;
    }
    ui.triggerMode = value as Move["kind"];
    render(s);
    return true;
  }
  if (type === "skip" && moves.some((m) => m.kind === "skip")) {
    commit(s, { kind: "skip" });
    return true;
  }
  if (type === "pick") {
    commit(
      s,
      index
        ? { kind: "pick", value: +value, copy: index }
        : { kind: "pick", value: +value },
    );
    return true;
  }
  if (type === "dropSkill") {
    const opt = ui.skillMenu.filter((m) => m.target === +value);
    beginSkill(s, opt);
    render(s);
    return true;
  }
  if (type === "revive") {
    ui.skillMenu = moves.filter(
      (m): m is SkillMove => m.kind === "skill" && m.slot === -2,
    );
    render(s);
    return true;
  }
  if (type === "exchange")
    beginSkill(
      s,
      moves.filter(
        (m): m is SkillMove =>
          m.kind === "skill" &&
          m.slot === -1 &&
          ui.selected === "hand:" + s.players[0].hand[m.target]?.id,
      ),
    );
  return false;
}

/** Pending skill steps: resolve, pick targets on the field, or review then apply a target. */
export function stepInput({ key, type, value, index, s }: Click, moves: Move[]): boolean {
  if (type === "resolve")
    beginSkill(
      s,
      moves.filter((m): m is SkillMove => m.kind === "skill"),
    );
  if (type === "unit") {
    const step = stepTarget(s, moves, +value as Seat, +index);
    if (step && reviewFieldPick(s)) ui.selected = ui.selected===key ? "" : key;
    else if (step) { commit(s, step); return true; }
  }
  if (type==="clearTarget") ui.selected="";
  if (type==="applyTarget" && reviewFieldPick(s) && ui.selected.startsWith("unit:")) {
    const [,side,slot]=ui.selected.split(":");
    const move=stepTarget(s,moves,+side as Seat,+slot);
    if(move) { commit(s,move); return true; }
  }
  render(s);
  return true;
}

/** Discard costs (ride from Ride Deck, Sentinel, skill costs): toggle and confirm. */
export function discardInput({ type, value, s }: Click): boolean {
  const discard = ui.discard!;
  if (type === "hand") discard.draft.toggle(value);
  if (type === "confirmDiscard" && discard.draft.confirmed) {
    commit(s, discard.draft.confirmed);
    return true;
  }
  render(s);
  return true;
}

/** Direct field targets, and heals during drive and damage checks. */
export function fieldInput({ type, value, index, s }: Click, moves: Move[]): boolean {
  if (type === "unit") {
    const target = fieldChoice(moves, +value as Seat, +index);
    if (target) { commit(s, target); return true; }
  }
  if (!ui.skillDraft && (s.phase === "drive" || s.phase === "damage")) {
    const heal = moves.find((m) => m.kind === "heal" && m.slot === +value);
    if (type === "heal" && heal) commit(s, heal);
    return true;
  }
  return false;
}

/** An open skill: choose its target, toggle payments and confirm. */
export function skillDraftInput({ type, value, index, s }: Click): boolean {
  const draft = ui.skillDraft!;
  if (type === "unit" && draft.accepts(+value as Seat, +index))
    draft.target = draft.target === +index ? undefined : +index;
  if (type === "pay") draft.togglePayment(+value);
  if (type === "confirmSkill" && draft.confirmed) {
    commit(s, draft.confirmed);
    return true;
  }
  render(s);
  return true;
}
