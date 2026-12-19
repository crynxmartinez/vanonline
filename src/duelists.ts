import type { Combat } from "./battle-scene";
import { cards } from "./cards";
import type { State, Seat } from "./game";
import { nations } from "./legacy";

type Expression = "focus" | "attack" | "pressure" | "confident";
const seats = [0, 1] as const;

// Only public cards identify a duelist. Unknown/legacy positions keep the avatar.
export function duelistNation(s: State, seat: Seat) {
  const player = s.players[seat];
  const persona = player.field[1] ?? player.heart;
  const nation = persona && cards[persona.key]?.nation;
  return nation && Object.hasOwn(nations, nation) ? nation : undefined;
}

export function verdictFace(outcome: Combat["outcome"], attacker: boolean): Expression {
  if (!outcome) return attacker ? "attack" : "pressure";
  const hit = outcome === "Hit" || outcome === "Ally retired";
  return hit === attacker ? "confident" : "pressure";
}

// Restoring a board never replays a previous cue.
export function expression(s: State, seat: Seat): Expression {
  if (s.winner !== undefined) return s.winner === seat ? "confident" : "pressure";
  if (s.phase === "damage") return verdictFace("Hit", s.active === seat);
  if (s.attack) return verdictFace(undefined, s.active === seat);
  return "focus";
}

export function mountDuelists(arena: HTMLElement, s: State) {
  for (const seat of seats) {
    const profile = arena.querySelector(".profile.side" + seat);
    const nation = duelistNation(s, seat);
    if (!profile || !nation) continue;
    const actor = document.createElement("span");
    actor.className = "duelist side" + seat;
    actor.setAttribute("aria-hidden", "true");
    actor.dataset.nation = nation;
    actor.dataset.expression = actor.dataset.resting = expression(s, seat);
    profile.classList.add("withDuelist");
    arena.append(actor);
  }
}

// A disposable online animation layer leaves both live nameplates visible.
export function react(arena: HTMLElement, seat: Seat, face?: Expression) {
  const board = arena.classList.contains("liveScene") ? arena.previousElementSibling : arena;
  const actor = board?.querySelector<HTMLElement>(".duelist.side" + seat);
  if (actor) actor.dataset.expression = face ?? actor.dataset.resting;
}

export function clashFaces(arena: HTMLElement, attacker: Seat, outcome?: Combat["outcome"]) {
  for (const seat of seats) react(arena, seat, verdictFace(outcome, seat === attacker));
}
