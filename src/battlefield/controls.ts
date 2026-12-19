import { type State, legal, type Move, actor, names } from "../game";
import { ui } from "./state";
import { promptBar } from "./board";
import { action, slots, isExerciseMove, icon } from "./markup";
import { boostRestriction, previewBattle } from "../battle";
import { info } from "../cards";
import { short } from "../visuals";
import { stepTitle } from "../abilities";
import { badge as mechanic } from "../skill-ui";
import { automaticCheck } from "../match";
import { resourceCost } from "../inspection";
import { stepControls, paymentBadges } from "./dialogs";
import { inspect } from "./selection";

export function visibleMoves(s: State) {
  const all = legal(s);
  if (!s.check || !ui.triggerMode || !all.some((m) => m.kind === ui.triggerMode))
    return all;
  return all.filter((m) => m.kind === ui.triggerMode);
}
export function controls(s: State, moves: Move[]) {
  if (ui.phantom) {
    const d = ui.phantom;
    const flip = d.route === "flip";
    if (!d.route) return promptBar("Flip 2 or discard a copy", "Phantom Blaster · Also retire 3 Allies",
      "<div>" + action("phantom:flip","Flip 2","mini") + action("phantom:copy","Copy","mini") + action("close","Back","mini") + "</div>");
    const cost = flip ? "Flip 2" : "Discard 1 copy";
    const instruction = d.paid ? "Retire 3 Allies · " + d.allies.length + "/3"
      : flip ? "Choose damage · " + d.resources.length + "/2" : "Choose a copy to discard";
    return promptBar(instruction, cost + (d.paid ? " · +10K / ★ +1 this turn" : " · Retire 3 Allies"),
      "<div>" + action("close","Back","mini") + (d.ready ? action("phantom:confirm","Pay & retire","mini confirm") : "") + "</div>");
  }
  if (ui.choices[0]?.kind === "strike") {
    const restriction = boostRestriction(s, ui.choices[0].from);
    const buttons = ui.pendingAttack
      ? action("strikeNow", "Attack", "primary advance")
      : ui.choices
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
  if (ui.strideDraft) {
    const sum = s.players[0].hand.reduce(
      (v, c) => v + (ui.strideDraft?.selected.has(c.id) ? info(c).grade : 0),
      0,
    );
    return promptBar(
      "Discard · Grade " + sum + " / 3+",
      "Stride · Choose from hand",
      "<div>" +
        action("close", "Cancel", "mini") +
        (ui.strideDraft.confirmed
          ? action("confirmStride", "Confirm", "mini confirm")
          : "") +
        "</div>",
    );
  }
  if (ui.discard) {
    const chosen = s.players[0].hand.find(
      (c) => c.id === ui.discard!.draft.selected,
    );
    return promptBar(
      chosen ? "Discard " + short(chosen) + "?" : "Choose a card to discard",
      ui.discard.title,
      `<div>${action("close", "Cancel", "mini")}${chosen ? action("confirmDiscard", "Confirm", "mini confirm") : ""}</div>`,
    );
  }
  if (!actor(s) && ["find", "soul", "legion"].includes(s.steps[0]?.kind))
    return "";
  if (s.steps.length && !ui.skillDraft)
    return actor(s)
      ? promptBar("Resolving…", names[1] + " · " + stepTitle(s.steps[0]))
      : stepControls(s, moves);
  if (!ui.skillDraft && (s.phase === "drive" || s.phase === "damage")) {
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
  if (ui.skillDraft) {
    const draft = ui.skillDraft;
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
  const guardCount = ui.guardDraft?.entries.length ?? s.attack?.guards.length ?? 0;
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
  if (ui.selected && turn && s.phase !== "stride") {
    const c = inspect(s, ui.selected)!;
    hint = short(c);
    extra = mini("detail", "Info");
    if (s.phase === "guard" && s.attack!.guards.length) {
      extra += mini("zone:Guardians", "Edit");
      hint = "";
    }
    if (ui.selected.startsWith("hand:")) {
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
      const i = Number(ui.selected.slice(-1));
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
