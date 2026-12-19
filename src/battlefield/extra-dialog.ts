import { type State, actor, legal } from "../game";
import { ui } from "./state";
import { pane, action } from "./markup";
import { escapeText as esc } from "../visuals";
import { challenges } from "../challenges";
import { suggestGuards } from "../guard-help";
import { saveStars } from "../campaign";
import { payment, preparePayment } from "../payment";
import { root, exitBoard, save } from "../hub";
import { publicLogCards } from "./drawers";
import { GuardDraft } from "../match";
import { canTakeOver, branchAt } from "../review";
import { caution, reviewPanel } from "./notices";
import { commit } from "./commit";
import { storeSession, resetUI, challengeAt, resetMatch, launch } from "./lifecycle";
import { replay, seek } from "./replay";
import { render } from "./render";
import { beginDiscard } from "./selection";

export function extraDialog(s: State) {
  if (ui.showHint && ui.challenge !== undefined)
    return pane(
      esc(challenges[ui.challenge].name),
      "<p>" +
        esc(challenges[ui.challenge].objective) +
        "</p><p>" +
        esc(challenges[ui.challenge].hint) +
        "</p>" +
        action("hint", "Back", "primary") +
        action("retryChallenge", "Restart", "quiet") +
        action("leaveChallenge", "Exit", "quiet"),
    );
  if (ui.pendingMove)
    return (
      '<div class="shade confirmShade"><section class="dialog"><p>' +
      esc(caution(s, ui.pendingMove)) +
      "</p>" +
      action("changeMind", "Change", "quiet") +
      action("acceptMove", "Confirm", "primary") +
      "</section></div>"
    );
  if (ui.assisting) {
    const base = ui.guardDraft?.base ?? s;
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
  if (ui.playback && ui.reviewOpen) return reviewPanel(ui.playback, s);
  if (ui.branch && ui.run?.result)
    return pane(
      "Practice result",
      "<p>Recorded · " +
        (ui.branch.source.result?.won ? "Victory" : "Defeat") +
        " in " +
        ui.branch.source.result?.turn +
        " turns<br>Practice · " +
        (ui.run.result.won ? "Victory" : "Defeat") +
        " in " +
        ui.run.result.turn +
        " turns</p>" +
        action("retryBranch", "Retry decision", "primary") +
        action("returnReplay", "Original replay", "quiet"),
    );
  if (ui.challenge !== undefined) {
    const c = challenges[ui.challenge],
      status = c.evaluate(s);
    if (status !== "play") {
      const n = status === "won" ? 1 + Number(c.bonus(s)) : 0;
      if (n) saveStars(ui.challenge, n);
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
export function extraInput(key: string, s: State) {
  const [op, arg] = key.split(":");
  if (ui.pendingMove) {
    const m = ui.pendingMove;
    ui.pendingMove = undefined;
    if (op === "acceptMove") commit(s, m, true);
    else {
      storeSession();
      render(s);
    }
    return true;
  }
  if (
    !ui.train &&
    !ui.playback &&
    !ui.options &&
    !actor(s) &&
    (op === "stageDamage" ||
      op === "payAll" ||
      (op === "gallery" &&
        !ui.preview &&
        ui.picker?.state === s &&
        (arg === "confirm" || /^\d+$/.test(arg))))
  ) {
    const batch = payment(s);
    if (batch) {
      if (op === "payAll" || arg === "confirm") {
        const paid = preparePayment(s, ui.paymentIds);
        if (paid) commit(s, paid.events[0].move, true, paid);
        return true;
      }
      const row = ui.picker?.rows[+arg];
      const id = op === "stageDamage" ? batch.zone[+arg]?.id : row?.card.id;
      if (!id || !batch.choices.includes(id)) return true;
      if (ui.picker && row) {
        ui.picker.selected = row;
        ui.picker.scroll = root.querySelector(".pickGrid")?.scrollTop ?? 0;
        ui.picker.focus = arg;
      }
      if (ui.paymentIds.includes(id))
        ui.paymentIds = ui.paymentIds.filter((x) => x !== id);
      else if (ui.paymentIds.length < batch.count) ui.paymentIds.push(id);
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
      ui.inspectingPower = undefined;
      ui.preview = card;
      render(s);
    } else {
      ui.inspectingPower = undefined;
      ui.zone = "Fight log";
      render(s);
    }
    return true;
  }
  if (
    (op === "assist" && !actor(s) && s.phase === "guard" && !s.steps.length) ||
    ui.assisting
  ) {
    if (op === "assist") ui.assisting = true;
    else if (op === "fill") {
      const base = ui.guardDraft?.base ?? s,
        plan = suggestGuards(base)[+arg];
      if (plan) {
        resetUI();
        ui.guardDraft ??= new GuardDraft(base);
        const first = plan.moves[0];
        if (first.kind === "sentinel") {
          ui.game = ui.guardDraft.clear();
          beginDiscard(
            ui.game,
            legal(ui.game).filter(
              (m) => m.kind === "sentinel" && m.id === first.id,
            ),
          );
        } else ui.game = ui.guardDraft.replace(plan.moves);
        storeSession();
      }
    } else ui.assisting = false;
    render(ui.game!);
    return true;
  }
  if (ui.challenge !== undefined) {
    if (key === "hint" || (ui.showHint && op === "close")) {
      ui.showHint = !ui.showHint;
      render(s);
      return true;
    }
    if (key === "retryChallenge") {
      challengeAt(ui.challenge);
      return true;
    }
    if (key === "leaveChallenge") {
      resetMatch();
      exitBoard("Challenges");
      return true;
    }
    if (challenges[ui.challenge].evaluate(s) !== "play") return true;
  }
  if (ui.branch && op === "returnReplay") {
    const b = ui.branch;
    replay(b.source);
    seek(b.frame);
    return true;
  }
  if (
    (ui.branch && op === "retryBranch") ||
    (ui.playback && op === "branch" && canTakeOver(s))
  ) {
    const b = ui.branch ?? { source: ui.playback!, frame: ui.frame };
    const r = branchAt(b.source, b.frame);
    launch(r, b);
    return true;
  }
  if (ui.playback) {
    if (op === "moments") {
      ui.playing = false;
      ui.reviewOpen = true;
    } else if (op === "mom") ui.momentType = arg;
    else if (op === "mark") {
      const bookmarks = new Set(ui.playback.bookmarks);
      if (bookmarks.has(ui.frame)) bookmarks.delete(ui.frame);
      else bookmarks.add(ui.frame);
      ui.playback.bookmarks = [...bookmarks];
      save();
    } else if (op === "close" && ui.reviewOpen) ui.reviewOpen = false;
    else return false;
    render(s);
    return true;
  }
  return false;
}
