import { type State, type Move, legal, actor } from "../game";
import { ui } from "./state";
import { pane, action, redraw, presentation } from "./markup";
import { data, save, root } from "../hub";
import { sound } from "../menu/audio";
import { objectives } from "../lessons";
import { challenges } from "../challenges";
import { escapeText as esc, portrait } from "../visuals";
import { stepTitle } from "../abilities";
import { info, rules } from "../cards";
import { compareBattle } from "../battle";
import { type Run } from "../records";
import { moment, canTakeOver } from "../review";
import { expanded } from "../cinema";

export function coach(s: State) {
  const t = ui.train!;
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
          ? ui.choices.length
            ? 2
            : ui.selected === "unit:0:1"
              ? 1
              : 0
          : s.phase !== "guard"
            ? 2
            : ui.guardDraft
              ? 1
              : 0;
  if (t.guided && data.lessons[t.index] < 3) {
    data.lessons[t.index] = step;
    data.checkpoints ??= {};
    data.checkpoints[t.index] = {
      seed: t.seed,
      moves: ui.lessonMoves.slice(),
      guards: ui.guardDraft?.entries.slice() || [],
      selected: ui.selected,
      marks: [...redraw],
      target: ui.choices.some((m) => m.kind === "strike"),
    };
    save();
  }
  const tip = t.tip || objectives[t.index]?.[step] || "Try a card or skill.";
  if (ui.folded)
    return `<div class="coach folded">${action("toggleCoach", "Help")}</div>`;
  return `<div class="coach">${action("toggleCoach", "−", "fold", "", "Hide guidance")}<b>${t.guided ? "Lesson " + (t.index + 1) + " · " + (step + 1) + "/3" : "Practice"}</b> ${tip} ${action(t.guided ? "retryStep" : "retry", t.guided ? "Retry step" : "Retry")} ${action(t.guided ? "exitTraining" : "newExample", t.guided ? "Skip" : "New")} ${!t.guided ? action("exitTraining", "Exit") : ""}</div>`;
}
export function challengeNotice() {
  const c = challenges[ui.challenge!];
  return action("hint", esc(c.name) + " · Hint", "challengeNote");
}
export function caution(s: State, m: Move) {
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
export function abilityNotice(s: State, overlay: string) {
  const step = s.steps[0];
  if (
    overlay ||
    ui.zone ||
    ui.playback ||
    step?.kind !== "effect" ||
    actor(s) ||
    ui.challenge !== undefined ||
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
export function reviewPanel(r: Run, s: State) {
  const list = r.events
    .map((e, i) => {
      const m = e.move.kind;
      const match =
        ui.momentType === "All" ||
        (ui.momentType === "Bookmarks" && r.bookmarks?.includes(i)) ||
        (ui.momentType === "Turns" && e.turn !== r.events[i - 1]?.turn) ||
        (ui.momentType === "Battles" && m === "strike") ||
        (ui.momentType === "Checks" && m === "reveal") ||
        (ui.momentType === "Skills" && ["skill", "pick"].includes(m)) ||
        (ui.momentType === "Key" &&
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
        i === ui.frame ? "primary" : "quiet",
      );
    })
    .join("");
  return pane(
    "Review decisions",
    '<div class="momentTabs">' +
      ["Key", "All", "Turns", "Battles", "Checks", "Skills", "Bookmarks"]
        .map((k) =>
          action("mom:" + k, k, ui.momentType === k ? "primary" : "quiet"),
        )
        .join("") +
      '</div><div class="momentList">' +
      (list || "No matching decisions") +
      "</div>" +
      action("close", "Back", "quiet") +
      (ui.frame < r.events.length
        ? action(
            "mark",
            r.bookmarks?.includes(ui.frame) ? "★ Remove" : "☆ Bookmark",
            "quiet",
          )
        : "") +
      (canTakeOver(s)
        ? action("branch", "Play from here", "primary")
        : "<p>Jump to your decision to take over.</p>"),
  );
}
export function feedback(old: State, s: State) {
  if (
    !ui.playback &&
    (s.phase === "over" ||
      s.players.some((p, i) => p.damage.length > old.players[i].damage.length))
  )
    sound(s.phase === "over" ? 190 : 320);
  if(presentation()==="Reduced Motion")return;
  const duration = 360 / (ui.playback ? ui.rate : data.prefs.speed);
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
