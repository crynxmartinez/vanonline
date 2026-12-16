import type { Card } from "./cards";
import type { State } from "./game";
import type {PublicEvent} from "./events";
import { cardMotions, type CardMotion, type Position } from "./motion";

const edges = {
  g: "G Zone",
  orders: "Order",
  bound: "Bind",
  ride: "Ride Deck",
};
type Anchor = {
  x: number;
  y: number;
  width: number;
  angle: number;
  node?: HTMLElement;
};

export function anchor(root: HTMLElement, at: Position, id: string): Anchor {
  const { zone, seat, index } = at;
  const find = (selector: string) => root.querySelector<HTMLElement>(selector);
  const board = root.getBoundingClientRect();
  const side = ".side" + seat;
  let node: HTMLElement | null;
  let angle = at.rest || zone === "damage" ? -90 : 0;
  let width = board.width * 0.04;
  switch (zone) {
    case "field":
    case "under":
    case "heart":
    case "mate":
      node = find(`[data-action="unit:${seat}:${index}"] .physical`);
      if (node) width = node.offsetWidth;
      break;
    case "damage":
      node = root.querySelectorAll<HTMLElement>(
        ".damage" + side + " .damageItem",
      )[index];
      if (node) width = node.offsetHeight;
      break;
    case "hand":
      node = seat
        ? find(".profile.side1 .icon")
        : find(
            `.handCard[data-action="hand:${id}"], [data-action="swapCard:${id}"] .picture`,
          );
      if (node && !seat) {
        angle = parseFloat(node.style.getPropertyValue("--fan-angle")) || 0;
        width = node.offsetWidth;
      }
      break;
    case "soul":
      node = find(".soul" + side);
      width *= 0.6;
      break;
    case "guard":
      node = find(".middle");
      break;
    case "check":
      node = find(".revealCard");
      if (node) width = node.offsetWidth;
      break;
    case "deck":
    case "drop":
      node = find(
        `.pile${side}[data-action="zone:${zone === "deck" ? "Deck" : "Drop"}"] .stack`,
      );
      if (node) width = node.offsetWidth;
      break;
    default:
      node = find(`.edge[data-action="zone:${edges[zone]}"]`);
  }
  const rect = node?.getBoundingClientRect();
  // During the opening dialogs the board itself has not mounted yet.
  let x = rect
    ? rect.left - board.left + rect.width / 2
    : board.width * (zone === "hand" ? 0.82 : 0.84);
  const y = rect
    ? rect.top - board.top + rect.height / 2
    : board.height * (seat ? 0.1 : 0.57);
  if (zone === "guard") x += Math.min(index, 5) * board.width * 0.025;
  const strip = node?.closest(".handStrip")?.getBoundingClientRect();
  if (strip)
    x = Math.min(
      strip.right - board.left,
      Math.max(strip.left - board.left, x),
    );
  return { x, y, width, angle, node: node ?? undefined };
}

const ease = "cubic-bezier(.25,.68,.32,1)";
export function fly(
  arena: HTMLElement,
  m: CardMotion,
  a: Anchor,
  b: Anchor,
  delay: number,
  tile: (c: Card) => string,
) {
  const el = document.createElement("div");
  el.className = "cardFlight side" + m.to.seat;
  el.dataset.motion = m.kind;
  el.dataset.route = m.from.zone + "-" + m.to.zone;
  el.setAttribute("aria-hidden", "true");
  const width = arena.clientWidth * 0.06;
  el.innerHTML = (m.face ? tile(m.face) : "") + '<span class="back"></span>';
  arena.append(el);
  const turn = m.from.hidden !== m.to.hidden;
  const flip = m.from.hidden ? 180 : 0;
  const finish = m.to.hidden ? 180 : 0;
  const special =
    m.kind === "ride" || m.kind === "persona" || m.kind === "stride";
  const inPlace = m.kind === "flip";
  const span = Math.hypot(a.x - b.x, a.y - b.y);
  const lift = Math.min(span * 0.16, width * (special ? 0.95 : 0.65));
  const duration = special
    ? 430
    : inPlace
      ? 265
      : m.kind === "call"
        ? 335
        : 280;
  function frame(
    x: number,
    y: number,
    size: number,
    angle: number,
    ry: number,
  ) {
    return `translate3d(${x}px,${y}px,0) translate(-50%,-50%) perspective(${width * 7}px) rotate(${angle}deg) rotateY(${ry}deg) scale(${size / width})`;
  }
  const landing = frame(b.x, b.y, b.width, b.angle, finish);
  const retire = m.from.zone === "field" && m.to.zone === "drop";
  const endInPile =
    retire ||
    [
      "soul",
      "guard",
      "bound",
      "orders",
      "g",
      "heart",
      "under",
      "mate",
    ].includes(m.to.zone) ||
    (m.to.zone === "hand" && m.to.seat === 1);
  const halfWidth = inPlace
    ? a.width * 1.1
    : Math.max(a.width, b.width, width) * (special ? 1.32 : 1.05);
  const arc = frame(
    (a.x + b.x) / 2,
    (a.y + b.y) / 2 - lift,
    halfWidth,
    (a.angle + b.angle) / 2,
    turn ? 90 : flip,
  );
  const animation = el.animate(
    [
      { transform: frame(a.x, a.y, a.width, a.angle, flip), opacity: 1 },
      {
        transform: arc,
        ...(retire ? {filter:"drop-shadow(0 .24cqw .24cqw #ffb576) drop-shadow(0 .7cqw .42cqw #f9593277)"} : {}),
        offset: inPlace ? 0.5 : turn ? 0.36 : 0.48,
        opacity: 1,
      },
      { transform: landing, offset: 0.93, opacity: endInPile ? 0.25 : 1 },
      { transform: landing, opacity: endInPile ? 0 : 1 },
    ],
    { duration, delay, easing: inPlace ? "ease-in-out" : ease, fill: "both" },
  );
  return animation;
}

function rotate(root: HTMLElement, m: CardMotion, at: Anchor, next: State) {
  const attack = next.attack;
  let x = 0,
    y = 0;
  if (
    m.kind === "rest" &&
    attack &&
    attack.from === m.to.index &&
    m.to.seat === next.active
  ) {
    const target = anchor(
      root,
      { ...m.to, seat: next.active === 1 ? 0 : 1, index: attack.to },
      "",
    );
    x = (target.x - at.x) * 0.13;
    y = (target.y - at.y) * 0.22;
  }
  const start = m.kind === "rest" ? 0 : -90;
  return at.node!.animate(
    [
      { transform: `rotate(${start}deg)` },
      { transform: `translate(${x}px,${y}px) rotate(-45deg) scale(1.07)` },
      { transform: `rotate(${at.angle}deg)` },
    ],
    { duration: x || y ? 295 : 225, easing: "cubic-bezier(.45,0,.2,1)" },
  );
}

function cue(arena: HTMLElement, at: Anchor, m: CardMotion, delay: number) {
  const label = document.createElement("span");
  label.className = "rideCue";
  label.setAttribute("aria-hidden", "true");
  label.textContent =
    m.kind === "persona"
      ? "Persona Ride"
      : m.kind === "stride"
        ? "Stride"
        : "Ride";
  label.style.left = at.x + "px";
  label.style.top = at.y + "px";
  arena.append(label);
  return label.animate(
    [
      { opacity: 0, transform: "translate(-50%,-10%) scale(.87)" },
      { opacity: 1, transform: "translate(-50%,-50%)", offset: 0.33 },
      { opacity: 1, transform: "translate(-50%,-50%)", offset: 0.73 },
      { opacity: 0, transform: "translate(-50%,-90%)" },
    ],
    { duration: 440, delay: delay + 120, easing: ease, fill: "both" },
  );
}

// Measure the old layout before render replaces the board. All motion is visual;
// the engine has already chosen the destination and paid any costs.
export function prepareMovement(
  root: HTMLElement,
  before: State,
  after: State,
  owned: ReadonlySet<string> = new Set(),
  playbackSpeed?:number,
  stagger=28,
  events:readonly PublicEvent[]=[],
) {
  const motions = cardMotions(before, after,events).filter(m => !owned.has(m.id));
  const reduced =
    document.documentElement.classList.contains("still") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flights = motions
    .filter((m) => m.kind !== "reveal")
    .map((m) => ({ m, from: anchor(root, m.from, m.id) }));
  const persona = motions.some((m) => m.kind === "persona");
  return async (tile: (c: Card) => string, check?: Animation) => {
    const arena = root.querySelector<HTMLElement>(".arena")!;
    const animations: Animation[] = check ? [check] : [];
    const hidden = new Set<HTMLElement>();
    const hide = (node?: HTMLElement | null) => {
      if (node) {
        node.classList.add("inTransit");
        hidden.add(node);
      }
    };
    let timeout = 0;
    try {
      const routes = flights.map((f) => ({
        ...f,
        to: anchor(root, f.m.to, f.m.id),
      }));
      let flightIndex = 0;
      for (const { m, from, to } of routes) {
        const node = to.node;
        // Surviving cards slide into their new slots, retaining their labels.
        if (m.kind === "shift") {
          if (!node || reduced) continue;
          const dx = from.x - to.x,
            dy = from.y - to.y;
          if (Math.hypot(dx, dy) < 1) continue;
          animations.push(
            node.animate(
              [
                {
                  transform: `translate(${dx}px,${dy}px) rotate(${from.angle}deg)`,
                },
                { transform: `translate(0,0) rotate(${to.angle}deg)` },
              ],
              { duration: 215, easing: ease },
            ),
          );
          continue;
        }
        if (reduced) {
          if (node)
            animations.push(
              node.animate([{ opacity: 0.65 }, { opacity: 1 }], {
                duration: 90,
              }),
            );
          continue;
        }
        if ((m.kind === "rest" || m.kind === "stand") && node) {
          animations.push(rotate(root, m, to, after));
          continue;
        }
        const ride = ["ride", "persona", "stride"].includes(m.kind);
        const delay =
          persona && m.to.zone === "hand"
            ? 335
            : ride
              ? 65
              : Math.min(flightIndex++, 4) * stagger;
        if (m.to.zone === "field") hide(node?.closest<HTMLElement>(".unit"));
        if (m.to.zone === "damage" || (m.to.zone === "hand" && !m.to.seat))
          hide(node);
        if (m.to.zone === "drop")
          hide(node?.querySelector<HTMLElement>(".sigil") ?? undefined);
        animations.push(fly(arena, m, from, to, delay, tile));
        if (ride) animations.push(cue(arena, to, m, delay));
      }
      if (!animations.length) return;
      const speed = playbackSpeed || Number(document.documentElement.style.getPropertyValue("--speed")) || 1;
      for (const animation of animations) if(animation!==check)animation.playbackRate = speed;
      // Visuals never own the decision. A new render can supersede this arena.
      arena.classList.add("moving");
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((resolve) => {
          timeout = window.setTimeout(resolve, Math.max(1100, Number(check?.effect?.getComputedTiming().endTime??0)*speed+150) / speed);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
      for (const anim of animations) anim.cancel();
      for (const node of hidden) node.classList.remove("inTransit");
      arena.querySelectorAll(".cardFlight,.rideCue").forEach((n) => n.remove());
      arena.classList.remove("moving");

    }
  };
}
