import type { State } from "./game";
import { slotX, slotY } from "./combat-ui";
import { short, sample } from "./visuals";
import "./skill-motion.css";

const easeOut = "cubic-bezier(0.23,1,0.32,1)";

// The arena is rebuilt for every interaction. Reattach live cues without
// replaying them when someone inspects a unit or selects a second target.
export function prepareSkillCues(
  root: HTMLElement,
  before: State | undefined,
  s: State,
  speed: number,
  reduced: boolean,
  handled: ReadonlySet<number> = new Set(),
) {
  const live = Array.from(root.querySelectorAll<HTMLElement>(".skillCue"));
  const seen = before?.skillCues?.at(-1)?.seq ?? 0;
  const fresh = before
    ? s.skillCues?.filter((cue) => cue.seq > seen && !handled.has(cue.seq))
    : undefined;
  return () => {
    const arena = root.querySelector<HTMLElement>(".arena");
    if (!arena || s.phase === "over") return;
    const header = s.steps.length
      ? arena.querySelector<HTMLElement>(
          ":scope > .shade .pickTop h2, :scope > .shade .dialog > h2",
        )
      : null;
    const mount = (node: HTMLElement) => {
      if (header) header.querySelector(".skillCue")?.remove();
      (header ?? arena).append(node);
    };
    for (const node of live) {
      const [side, slot] = node.dataset.slot!.split("-").map(Number);
      if (header && !node.closest("h2")) continue;
      if (s.players[side].field[slot]?.id === node.dataset.unit) mount(node);
    }
    for (const cue of fresh ?? []) {
      const { seat, slot, key, kind } = cue;
      const unit = s.players[seat].field[slot];
      const position = seat + "-" + slot;
      arena.querySelector('.skillCue[data-slot="' + position + '"]')?.remove();
      const node = document.createElement("div");
      node.className = "skillCue " + (kind === "ACT" ? "manual" : "auto");
      node.setAttribute("role", "status");
      node.dataset.slot = position;
      const x = slot < 0 ? (seat ? 83 : 17) : slotX(slot) / 21.6;
      const y = slot < 0 ? (seat ? 15 : 82) : slotY(seat, slot) / 10;
      node.style.setProperty("--skill-x", x + "%");
      node.style.setProperty("--skill-y", y + "%");
      const name = key === null ? "Hand" : short(sample(key));
      node.setAttribute(
        "aria-label",
        (seat ? "Opponent" : "Your side") +
          " · " +
          name +
          " · " +
          kind +
          " skill",
      );
      const ring = document.createElement("i");
      const badge = document.createElement("b");
      badge.textContent = kind;
      const title = document.createElement("span");
      title.textContent = name;
      badge.append(title);
      // Never highlight the replacement if the source left its circle as a cost.
      if (!cue.departed && unit?.key === key) {
        node.dataset.unit = unit.id;
        node.append(ring);
      } else node.classList.add("departed");
      node.append(badge);
      mount(node);
      const arrival = unit && before?.players[seat].field[slot]?.id !== unit.id;
      const delay =
        !header && !reduced && arrival ? (slot === 1 ? 430 : 280) / speed : 0;
      const duration = Math.max(100, 180 / speed);
      const hold = Math.max(700, 950 / speed);
      if (!reduced) {
        badge.animate(
          [
            { transform: "translateX(-15%)", opacity: 0 },
            { transform: "translateX(0)", opacity: 1 },
          ],
          { duration, delay, easing: easeOut, fill: "backwards" },
        );
        if (!header && ring.parentNode) {
          arena.querySelector('[data-action="unit:'+seat+':'+slot+'"] .physical')
            ?.animate(lift, {duration:360/speed,delay,easing:easeOut});
          ring.animate(
            [
              { transform: "scale(.92)", opacity: 0 },
              { transform: "scale(1)", opacity: 1 },
            ],
            { duration, delay, easing: easeOut, fill: "backwards" },
          );
          ring.animate(
            [
              { transform: "scale(1)", opacity: 1 },
              { transform: "scale(1.22)", opacity: 0 },
            ],
            {
              pseudoElement: "::after",
              duration: Math.max(125, 225 / speed),
              delay: delay + duration / 2,
              easing: easeOut,
              fill: "both",
            },
          );
        }
      }
      node.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: delay + hold,
        duration: reduced ? 150 : duration,
        fill: "forwards",
      });
      window.setTimeout(
        () => node.remove(),
        delay + hold + (reduced ? 150 : duration),
      );
    }
  };
}

export const lift = [
  {translate:"0 0",scale:"1"},
  {translate:"0 -10%",scale:"1.09",filter:"brightness(1.4) drop-shadow(0 0 6px #56efff)",offset:0.42},
  {translate:"0 0",scale:"1"},
];
