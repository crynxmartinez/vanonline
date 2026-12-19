import { type Move, type SkillMove, type State } from "../../game";
import { ui } from "../state";
import { StrideDraft } from "../../match";
import { isExerciseMove } from "../markup";
import { commit } from "../commit";
import { Click } from "../interact";
import { beginSkill, inspect, beginDiscard } from "../selection";
import { render } from "../render";

/** Action-bar buttons for the selected card or unit. Only "advance" can finish the click. */
export function menuInput({ type, value, s }: Click, moves: Move[]): boolean {
  const i = Number(ui.selected.slice(-1));
  if (type === "activate")
    beginSkill(
      s,
      ui.skillMenu.filter((m) => m.effect === value),
    );
  if (type === "special") {
    if (s.phase === "stride") ui.strideDraft = new StrideDraft(moves);
    else ui.choices = moves.filter(isExerciseMove);
  }
  if (type === "advance") {
    const m = moves.find((v) =>
      ["main", "battle", "end", "pass"].includes(v.kind),
    );
    if (m) { commit(s, m); return true; }
  }
  if (type === "detail") ui.preview = inspect(s, ui.selected);
  if (type === "handAll") ui.zone = "Hand";
  if (type === "rides")
    beginDiscard(
      s,
      moves.filter((m) => m.kind === "ride"),
    );
  if (type === "fromHand")
    ui.choices = moves.filter(
      (m) => m.kind === "handRide" && ui.selected === "hand:" + m.id,
    );
  if (type === "swap")
    ui.choices = moves.filter((m) => m.kind === "swap" && m.slot === i % 3);
  if (type === "skill")
    beginSkill(
      s,
      moves.filter((m): m is SkillMove => m.kind === "skill" && m.slot === i),
    );
  if (type === "defend") defendChoices(s, moves);
  return false;
}

/** "Guard" in the action bar: a selected Sentinel goes to its discard cost, otherwise list every guard. */
export function defendChoices(s: State, moves: Move[]) {
  const guards = moves.filter(
    (m) =>
      m.kind === "guard" ||
      m.kind === "sentinel" ||
      m.kind === "blitz" ||
      m.kind === "gGuard",
  );
  if (ui.selected.startsWith("hand:")) {
    beginDiscard(
      s,
      guards.filter(
        (m) => m.kind === "sentinel" && ui.selected === "hand:" + m.id,
      ),
    );
  } else {
    // Show each Sentinel once. Its cost is selected from the hand on the field.
    const seen = new Set<string>();
    ui.choices = guards.filter((m) => {
      if (m.kind !== "sentinel") return true;
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }
}

/** Tapping a hand card while guarding: guard directly or offer its Sentinel / special guard. */
export function guardHandInput({ type, value, s }: Click, moves: Move[]): boolean {
  if (type !== "hand" || s.phase !== "guard") return false;
  if (moves.some((m) => m.kind === "guard" && m.id === value)) {
    const sentinel = moves.find(
      (m) => (m.kind === "sentinel" || m.kind === "gGuard") && m.id === value,
    );
    if (!sentinel) { commit(s, { kind: "guard", id: value }); return true; }
    ui.choices = [
      ...(sentinel.kind === "gGuard"
        ? moves.filter((m) => m.kind === "gGuard" && m.id === value)
        : [sentinel]),
      { kind: "guard", id: value },
    ];
    render(s);
    return true;
  }
  const special = moves.find(
    (m) => (m.kind === "blitz" || m.kind === "gGuard") && m.id === value,
  );
  if (special) {
    ui.choices = [special];
    render(s);
    return true;
  }
  return false;
}

/** Select a hand card or unit, list deploy / attack choices for it, or inspect on a second tap. */
export function selectInput({ key, type, value, index, s }: Click, moves: Move[]) {
  if (type !== "hand" && type !== "unit") return;
  ui.zone = "";
  if (type === "unit")
    ui.choices = moves.filter(
      (m) =>
        (m.kind === "deploy" &&
          value === "0" &&
          m.slot === +index &&
          ui.selected === "hand:" + m.id) ||
        (m.kind === "strike" &&
          value === "1" &&
          m.to === +index &&
          ui.selected === "unit:0:" + m.from),
    );
  if (!ui.choices.length) {
    if (key === ui.selected || (type === "unit" && value === "1"))
      ui.preview = inspect(s, key);
    else ui.selected = inspect(s, key) ? key : "";
  }
}
