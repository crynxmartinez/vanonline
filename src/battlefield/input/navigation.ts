import { type Move, actor } from "../../game";
import { ui } from "../state";
import { isFieldZone, isSlide, zoneView } from "../../zones";
import { root, data } from "../../hub";
import { resetUI, storeSession } from "../lifecycle";
import { reviewFieldPick } from "../dialogs";
import { zoneContent, publicLogCards } from "../drawers";
import { guardianCards } from "../../match";
import { redraw } from "../markup";
import { commit } from "../commit";
import { Click } from "../interact";
import { render } from "../render";
import { beginDiscard } from "../selection";

/**
 * Drawers, guard editing, redraw and listed choices.
 * Returns true when fully handled, false when handled but the caller should
 * still render, and undefined when the key is not a navigation key.
 */
export function navigationInput({ key, type, value, index, s, owner }: Click, moves: Move[]): boolean | undefined {
  if (type === "close") {
    if (ui.preview && (isFieldZone(ui.zone) || ui.zone === "Fight log")) {
      ui.preview = undefined;
      render(s);
      const drawer = root.querySelector("aside");
      if (drawer) drawer.scrollTop = ui.previewScroll;
      return true;
    }
    if (ui.preview) ui.preview = undefined;
    else if (ui.zone) ui.zone = "";
    else resetUI();
    return false;
  }
  if (type === "zone") {
    ui.zoneOwner = owner ?? (isSlide(ui.zone) && isSlide(value) ? ui.zoneOwner : 0);
    ui.zone = ui.zone === value ? "" : value;
    if (!ui.skillDraft && !reviewFieldPick(s) && ui.zone !== "Fight log" && ui.choices[0]?.kind !== "strike")
      ui.selected = "";
    return false;
  }
  if (type === "owner" && isSlide(ui.zone)) {
    const next = value === "1" ? 1 : 0;
    if (ui.zoneOwner !== next) {
      ui.zoneOwner = next;
      const drawer = root.querySelector("aside")!;
      drawer.innerHTML = zoneContent(s, ui.zone);
      drawer.scrollTop = 0;
    }
    root
      .querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus({ preventScroll: true });
    return true;
  }
  if (
    (type === "removeGuard" || type === "clearGuards") &&
    ui.guardDraft &&
    ui.zone === "Guardians" &&
    s.phase === "guard" &&
    actor(s) === 0
  ) {
    ui.discard = undefined;
    ui.game =
      type === "clearGuards" ? ui.guardDraft.clear() : ui.guardDraft.remove(+value);
    if (!ui.guardDraft.entries.length) {
      ui.guardDraft = undefined;
      ui.zone = "";
    }
    storeSession();
    render(ui.game, s, false, true);
    return true;
  }
  if (type === "rules") { ui.zone = "Rules"; return false; }
  if (type === "peek") {
    ui.previewScroll = root.querySelector("aside")?.scrollTop ?? 0;
    const visible =
      ui.zone === "Fight log"
        ? publicLogCards(s)
        : ui.zone === "Guardians"
          ? guardianCards(s)
          : isFieldZone(ui.zone) && Number(value) === ui.zoneOwner
            ? zoneView(s, ui.zoneOwner, ui.zone).cards
            : [];
    ui.preview = visible.find((c) => c?.id === index) ?? undefined;
    return false;
  }
  if (type === "swapCard") {
    if (!redraw.delete(value)) redraw.add(value);
    storeSession();
    return false;
  }
  if (type === "keepAll") { commit(s, { kind: "redraw", ids: [] }); return true; }
  if (type === "keep") { commit(s, { kind: "redraw", ids: [...redraw] }); return true; }
  if (type === "do" && ui.choices[+value]) {
    const choice = ui.choices[+value];
    if (choice.kind === "strike" && data.prefs.confirm) {
      ui.pendingAttack = choice;
      render(s);
      return true;
    }
    if (choice.kind !== "sentinel") { commit(s, choice); return true; }
    beginDiscard(
      s,
      moves.filter((m) => m.kind === "sentinel" && m.id === choice.id),
    );
    return false;
  }
  return undefined;
}
