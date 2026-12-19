import { type State, type Move, type Seat, type SkillMove, actor, legal, names, offense, defense } from "../game";
import { badge as mechanic, keywordGuide } from "../skill-ui";
import { promptBar, label } from "./board";
import { ui } from "./state";
import { payment } from "../payment";
import { stepTitle } from "../abilities";
import { resourceCost, resourceBranches, availability, forecast } from "../inspection";
import { action, pane, detail, backButton, shieldInPlay, redraw } from "./markup";
import { escapeText as esc, portrait, short, face } from "../visuals";
import { usesGallery, CardPicker } from "../picker";
import { approvedLabel } from "../approved";
import { reviewLabel } from "../review-effects";
import { info, skillsFor } from "../cards";
import { sourceOf } from "../timing";
import { publicRecap } from "./drawers";
import { unitCritical } from "../battle";
import { unitDetail } from "../combat-ui";
import { matchMenu } from "./replay";
import { extraDialog } from "./extra-dialog";
import { coach } from "./notices";


export function stepTarget(s: State, moves: Move[], id: Seat, i: number) {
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
export function reviewFieldPick(s: State) {
  const step=s.steps[0];
  return step?.kind==="effect" && (step.remaining>1 || (step.identity?.initial ?? 0)>1)
    && ["retire","enemy","freeze","sacrifice"].includes(step.mode);
}
export function paymentBadges(move: SkillMove) {
  const flip = move.payment.length ? mechanic("Flip", move.payment.length) : "";
  const vent =
    move.effect === "sweep" ? 8 : move.effect === "vortex" ? (move.payment.length === 2 ? 2 : 8) : move.soul?.length;
  return [flip, vent ? mechanic("Vent", vent) : ""].filter(Boolean).join(" + ");
}
export function stepControls(s: State, moves: Move[]) {
  const step = s.steps[0];
  const ability = moves.find((m) => m.kind === "skill");
  if (step.kind === "priority")
    return promptBar("Choose a skill", "Resolve the first effect");
  if (step.kind === "effect") {
    const batch = !ui.train && payment(s);
    if (batch && batch.flip)
      return promptBar(
        "Choose damage · " + ui.paymentIds.length + "/" + batch.count,
        stepTitle(step) + " · " + resourceCost(s, "Flip " + batch.count).changes,
        "<div>" +
          (ui.paymentIds.length ? action("clearCost","Back","mini") : moves.some((m) => m.kind === "skip")
            ? action("skip", "Decline", "mini")
            : "") +
          (batch.count === ui.paymentIds.length
            ? action("payAll", "Confirm", "mini confirm")
            : "") +
          "</div>",
      );
    const forcedRetire = step.approved?.op === "forceRetire";
    const initial = forcedRetire ? step.remaining : Math.max(step.identity?.initial ?? 0, step.remaining);
    const staged = reviewFieldPick(s) && ui.selected.startsWith("unit:");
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
export function stepDialog(s: State) {
  const step = s.steps[0];
  if (!step || actor(s) || ui.zone || ui.preview) return "";
  if (usesGallery(step)) {
    if (ui.picker?.state !== s) ui.picker = new CardPicker(s);
    ui.picker.batch = !ui.train ? payment(s) : undefined;
    ui.picker.staged = ui.paymentIds;
    return ui.picker.html();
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

export function dialog(s: State) {
  const p = s.players[0];
  if (ui.online && s.phase === "over") return pane(
    s.winner === undefined ? "Match ended" : s.winner === 0 ? "Victory" : "Defeat",
    "<p>" + esc(s.reason ?? "Match complete") + "</p>" + publicRecap(s) +
    (ui.online.ranked ? "<p>Ranked · See your rating and awards under Fight → Ranked.</p>" : "") +
    action("onlineNext","Find Next Match","primary") + action("onlineHome","Back to Fight","quiet"),
  );
  if (ui.options) return matchMenu();
  if (ui.preview) {
    const c = ui.preview;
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
      detail(c,ui.zone==="Guardians" ? shieldInPlay(s,c) : undefined) +
      '<div class="conditions">' + extra + '</div>' + unitDetail(s,c) +
      (s.attack ? "<p>" + esc(forecast(s)) + "</p>" : "") + '</section></div>';
  }
  const extra = extraDialog(s);
  if (extra) return extra;
  if (ui.run && s.phase === "over") return "";
  if (ui.playback) return "";
  if (ui.train && (ui.train.done || s.phase === "over")) return coach(s);
  if (s.phase === "opening")
    return pane(
      "Choose turn order",
      s.active
        ? "<p>" + names[1] + " won the toss and is choosing…</p>"
        : "<p>You won the toss. The first player skips their first battle.</p>" +
            action("first:0", "Go first", "primary") +
            action("first:1", "Go second", "quiet"),
    );
  if (ui.zone === "Rules")
    return pane(
      "Legacy Prem · Quick guide",
      `<p>For Ride Deck and discard costs, tap a card in hand, then confirm. To ride from hand, select a unit and tap Ride. Tap a hand unit, then a highlighted circle to call. P marks your Persona and A marks an Ally. Tap your unit twice for its skills and power sources. During battle, tap ATK or DEF for the full breakdown.</p>
 <p>Front units attack. Boost with a standing grade 0 or 1 behind them. Edit guards until you confirm. Ties hit. A grade 3 Persona normally gets two checks. Checks reveal automatically. Choose trigger order with the effect buttons. Tap highlighted targets. A deck search commits its cost before revealing cards.</p>
 <p>Every grade 3 starts at 11K. Six damage or an empty deck loses. Eligible decks can Stride after riding. Tap More for additional Main skills when available.</p>${keywordGuide()}${backButton()}`,
    );
  if (ui.zone === "Hand")
    return pane(
      "Your hand",
      '<div class="opening wrap">' +
        p.hand
          .map((c) => action("hand:" + c.id, portrait(c), "thumb"))
          .join("") +
        "</div>" +
        backButton(),
    );
  if (ui.skillMenu[0]?.slot === -2)
    return pane(
      "Drop skills",
      '<div class="choose">' +
        [...new Set(ui.skillMenu.map((m) => m.target))]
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
  if (ui.skillMenu.length) {
    const c = p.field[ui.skillMenu[0].slot]!;
    return pane(
      "Choose skill",
      detail(c) +
        [...new Set(ui.skillMenu.map((m) => m.effect))]
          .map((id) => {
            const move = ui.skillMenu.find((m) => m.effect === id)!;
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
  if (ui.choices[0]?.kind === "strike") return "";
  const decisionPane = stepDialog(s);
  if (decisionPane) return decisionPane;
  if (ui.choices.length) {
    const m = ui.choices[0];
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
        ui.choices
          .map((v, i) =>
            action(
              "do:" + i,
              label(s, v),
              ui.choices.length === 1 ? "primary" : "quiet",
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
