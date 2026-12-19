// Camera language on the real hit: zoom punch, a directional shake and a hit pause.
// Every move is a Web Animation composited on top of the board's own motion,
// registered with the layer so a cancelled scene resets the arena at once.
import type { FxLayer } from "./layer";
import type { Rng } from "./rng";

/** A quick zoom toward the impact, then back. */
export function punch(layer: FxLayer, el: HTMLElement, amount: number, ms: number) {
  layer.track(
    el.animate(
      [{ transform: "scale(1)" }, { transform: `scale(${1 + amount})`, offset: 0.22 }, { transform: "scale(1)" }],
      { duration: ms, easing: "ease-out", composite: "add" },
    ),
  );
}

/** A decaying shake pushed along (dx, dy), with seeded jitter. */
export function shake(layer: FxLayer, el: HTMLElement, r: Rng, dx: number, dy: number, amp: number, ms: number) {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const frames: Keyframe[] = [{ transform: "translate(0px, 0px)" }];
  const n = 7;
  for (let i = 1; i < n; i++) {
    const fall = (1 - i / n) ** 1.6;
    const push = i === 1 ? 1 : r.range(-0.6, 0.6);
    const x = (ux * push + r.range(-0.35, 0.35)) * amp * fall;
    const y = (uy * push + r.range(-0.35, 0.35)) * amp * fall;
    frames.push({ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)` });
  }
  frames.push({ transform: "translate(0px, 0px)" });
  layer.track(el.animate(frames, { duration: ms, easing: "linear", composite: "add" }));
}

/** Freeze every running animation on the board for `ms`, then let it continue. */
export function hitPause(layer: FxLayer, el: HTMLElement, ms: number) {
  const running = el.getAnimations({ subtree: true }).filter((a) => a.playState === "running");
  for (const a of running) a.pause();
  layer.later(() => {
    for (const a of running) if (a.playState === "paused") a.play();
  }, ms);
}

/** A squash and a tilt away from the attacker, composited on the card's own motion. */
export function jolt(layer: FxLayer, el: HTMLElement | null | undefined, tilt: number, ms: number, strength = 1) {
  if (!el) return;
  const sx = 1 + 0.07 * strength, sy = 1 - 0.09 * strength;
  layer.track(
    el.animate(
      [
        { transform: "rotate(0deg) scale(1, 1)" },
        { transform: `rotate(${tilt}deg) scale(${sx}, ${sy})`, offset: 0.18 },
        { transform: `rotate(${-tilt * 0.35}deg) scale(0.98, 1.03)`, offset: 0.5 },
        { transform: "rotate(0deg) scale(1, 1)" },
      ],
      { duration: ms, easing: "ease-out", composite: "add" },
    ),
  );
}
