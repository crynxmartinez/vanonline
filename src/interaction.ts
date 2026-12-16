import { legal, type State } from "./game";
import type { PublicEvent } from "./events";

export function sameDecision(a: State, b: State) {
  const key = ({ log, battles, skillCues, ...state }: State) =>
    JSON.stringify(state);
  return (
    key(a) === key(b) && JSON.stringify(legal(a)) === JSON.stringify(legal(b))
  );
}
export function highlights(events: PublicEvent[]) {
  const kinds = ["cost", "power", "battle", "choice", "status"];
  return kinds.flatMap((kind) =>
    events
      .filter((e) => e.kind === kind && !e.text.startsWith("Rest"))
      .map((e) => e.text),
  );
}
export function dropMove(s: State, id: string, dest: string) {
  return legal(s).find((m) => {
    if (!("id" in m) || m.id !== id) return false;
    if (m.kind === "handRide") return dest === "unit:0:1";
    if (m.kind === "deploy") return dest === "unit:0:" + m.slot;
    return dest === "guard" && ["guard", "sentinel", "blitz"].includes(m.kind);
  });
}

// Use vertical intent to start a drag. Horizontal scrolling stays native.
export function bindDrags(
  root: HTMLElement,
  getState: () => State | undefined,
  play: (key: string) => void,
  suppress: () => void,
) {
  let origin:
    | { s: State; id: string; x: number; y: number; pointer: number }
    | undefined;
  let ghost: HTMLElement | undefined;
  function clear() {
    ghost?.remove();
    ghost = undefined;
    origin = undefined;
    root.querySelector(".dropReady")?.classList.remove("dropReady");
  }
  function destination(e: PointerEvent) {
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const node = hit?.closest<HTMLElement>(
      '.unit,.battleScore,.middle,[data-action="defend"]',
    );
    const key = node?.matches(".unit")
      ? node.dataset.action
      : node
        ? "guard"
        : undefined;
    return { node, key };
  }
  root.addEventListener("pointerdown", (e) => {
    clear();
    const button = (e.target as Element).closest<HTMLButtonElement>(
      ".handCard:not(:disabled)",
    );
    const s = getState();
    if (
      !button ||
      !s ||
      !e.isPrimary ||
      e.button !== 0 ||
      !button.dataset.action?.startsWith("hand:")
    )
      return;
    const id = button.dataset.action.slice(5);
    if (
      !legal(s).some(
        (m) =>
          "id" in m &&
          m.id === id &&
          ["deploy", "handRide", "guard", "sentinel", "blitz"].includes(m.kind),
      )
    )
      return;
    origin = { s, id, x: e.clientX, y: e.clientY, pointer: e.pointerId };
  });
  root.addEventListener("pointermove", (e) => {
    if (!origin || origin.pointer !== e.pointerId) return;
    if (origin.s !== getState()) return clear();
    if (!ghost) {
      if (
        Math.abs(e.clientX - origin.x) > 12 &&
        Math.abs(e.clientY - origin.y) < 12
      )
        return clear();
      if (e.clientY > origin.y - 12) return;
      root.setPointerCapture(e.pointerId);
      ghost = document.createElement("div");
      ghost.className = "dragHint";
      root.append(ghost);
    }
    ghost.style.left = e.clientX + "px";
    ghost.style.top = e.clientY + "px";
    root.querySelector(".dropReady")?.classList.remove("dropReady");
    const { node, key } = destination(e);
    const move = key && dropMove(origin.s, origin.id, key);
    if (move) node?.classList.add("dropReady");
    ghost.textContent = move
      ? move.kind === "deploy"
        ? "Call"
        : move.kind === "handRide"
          ? "Ride"
          : "Guard"
      : "Release to cancel";
  });
  root.addEventListener("pointerup", (e) => {
    const from = origin,
      key = destination(e).key;
    const moved = !!ghost;
    clear();
    if (!from || !moved || from.pointer !== e.pointerId) return;
    suppress();
    if (!key || getState() !== from.s || !dropMove(from.s, from.id, key))
      return;
    play("hand:" + from.id);
    if (key !== "guard") play(key === "unit:0:1" ? "fromHand" : key);
  });
  for (const event of ["pointercancel", "lostpointercapture"])
    root.addEventListener(event, clear);
  window.addEventListener("blur", clear);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") clear();
  });
}
