import { type State, type Seat, actor } from "../game";
import { ui } from "./state";
import { root } from "../hub";
import { visibleMoves } from "./controls";
import { sceneGate, viewInput } from "./input/view";
import { strikeLock, galleryInput, phantomInput } from "./input/picker";
import { custom } from "./input/custom";
import { navigationInput } from "./input/navigation";
import { turnInput } from "./input/turn";
import { render } from "./render";
/** One battlefield click, parsed once and handed to each input handler in turn. */
export interface Click {
  key: string;
  type: string;
  value: string;
  index: string;
  s: State;
  owner?: Seat;
}

/**
 * Route a battlefield action key through the input handlers.
 * Order matters: each handler returns true when it has fully handled the key
 * (including any render), otherwise the next one is tried. Unhandled or
 * fall-through keys end with a plain render.
 */
export function interact(key: string, owner?: Seat) {
  if (sceneGate(key)) return;
  if (root.hasAttribute("aria-busy")) return;
  const [type, value, index] = key.split(":");
  const s = ui.game;
  if (!s || root.classList.contains("menuRoot")) return;
  const c: Click = { key, type, value, index, s, owner };
  if (viewInput(c)) return;
  if (strikeLock(c)) return;
  if (galleryInput(c)) return;
  if (phantomInput(c)) return;
  if (custom(key, s)) return;
  const moves = visibleMoves(s);
  const nav = navigationInput(c, moves);
  if (nav === true) return;
  if (nav === undefined && s.phase !== "over" && actor(s) === 0 && s.phase !== "redraw" && turnInput(c, moves)) return;
  render(s);
}
