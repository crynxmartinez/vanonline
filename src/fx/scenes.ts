// Celestial Eclipse effects for the Ride and the Trigger check.
// The cards keep their own motion; these draw only light on the fx layer.
import { focusLines, starburst } from "./anime";
import { eclipse, engravingWave, magicCircle, risingPillars, solarCore, THEME } from "./celestial";
import { layer, type Box } from "./layer";
import { burst } from "./particles";
import { nationOf, PALETTES, type Tones } from "./palettes";
import { rng } from "./rng";
import { clamp01, ease, glow } from "./signature";

export type RideKind = "ride" | "persona" | "stride";
export type TriggerKind = "Critical" | "Draw" | "Stand" | "Heal" | "Front";

const tone = (lit: string, glowRgb: string, hi = THEME.ivory): Tones =>
  Object.freeze({ ink: `rgba(${glowRgb},0.4)`, dark: lit, mid: lit, lit, hi, glow: glowRgb });

/** Theme colour roles per trigger: impact is solar, actions cyan, heal ivory-mint. */
export const TRIGGER_TONES: Readonly<Record<TriggerKind, Tones>> = Object.freeze({
  Critical: tone(THEME.solar, THEME.solarRgb),
  Draw: tone(THEME.cyan, THEME.cyanRgb),
  Stand: tone("#7ad8ff", "122,216,255"),
  Heal: tone("#83ffd6", "131,255,214"),
  Front: tone(THEME.gold, THEME.goldRgb),
});

/** Runs draw(ctx, k, now) for ms after an optional delay. */
function timed(delay: number, ms: number, draw: (ctx: CanvasRenderingContext2D, k: number, now: number) => void) {
  const start = performance.now() + delay;
  layer.add((ctx, now) => {
    if (now < start) return true;
    const k = clamp01((now - start) / Math.max(1, ms));
    draw(ctx, k, now);
    return k < 1;
  });
}

function motes(t: Tones, x: number, y: number, n: number, u: number, seed: number) {
  layer.emit(burst(rng(seed), n, { kind: "mote", x, y, tones: t, g: -150 * u, drag: 1.3 }, {
    dir: -Math.PI / 2, spread: 2.6, speed: [40 * u, 220 * u], life: [0.7, 1.4], size: [1.4 * u, 3 * u],
  }));
}

/**
 * Ride: the vanguard circle engraves itself as the new card flies in, light
 * pillars rise, and the landing (at 81 % of the step) answers with a gold
 * flare and an engraving wave. Persona Ride and Stride raise the eclipse.
 */
export function rideFx(o: { at: () => Box | undefined; ms: number; grade: number; kind: RideKind; nation?: string; seed: number }) {
  const t = PALETTES[nationOf(o.nation)];
  const awaken = o.kind !== "ride";
  const power = (o.grade >= 3 ? 1.25 : 1) * (awaken ? 1.2 : 1);
  const land = o.ms * 0.81;
  const start = performance.now();
  layer.add((ctx, now) => {
    const b = o.at();
    if (!b) return false;
    const elapsed = now - start;
    const k = ease.out(clamp01(elapsed / land));
    const fade = clamp01((elapsed - land - 200) / 600);
    const c = { x: b.x + b.w / 2, y: b.y + b.h * 0.82 };
    const r = b.w * 1.05 * power;
    magicCircle(ctx, c, r, k, fade, now, t, o.seed);
    if (elapsed < land) risingPillars(ctx, c, r, k, now, t, o.seed);
    if (awaken) eclipse(ctx, { x: b.x + b.w / 2, y: b.y - b.h * 0.3 }, b.w * 0.34 * power, k * (1 - fade), now, o.seed);
    return fade < 1;
  });
  let landed = false;
  timed(land, 700, (ctx, k) => {
    const b = o.at();
    if (!b) return;
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const u = b.w / 100;
    if (!landed) {
      landed = true;
      motes(t, c.x, b.y + b.h * 0.8, Math.round(18 * power), u, o.seed);
    }
    solarCore(ctx, c, b.w * 0.9 * power, Math.min(1, k * 1.6), awaken ? THEME.solarRgb : THEME.goldRgb);
    starburst(ctx, c, b.w * 1.3 * power, awaken ? 16 : 10, o.seed, Math.min(1, k * 1.5), t);
    engravingWave(ctx, { x: c.x, y: b.y + b.h * 0.85 }, b.w * 2.2 * power, k, o.seed, THEME.goldRgb);
  });
}

/**
 * Trigger check: at the moment the card turns face-up, a trigger answers in its
 * colour role. Every trigger engraves a circle and rises motes; Critical bursts
 * solar, Draw spins cyan focus lines, Heal raises mint pillars, Front flares gold
 * across the field. A card with no trigger gets only a faint gold ring.
 */
export function triggerFx(o: { card: () => Box | undefined; delay: number; duration: number; trigger?: TriggerKind; seed: number }) {
  const at = o.delay + o.duration * 0.5;
  if (!o.trigger) {
    timed(at, 600, (ctx, k) => {
      const b = o.card();
      if (b) engravingWave(ctx, { x: b.x + b.w / 2, y: b.y + b.h * 0.9 }, b.w * 1.4, k, o.seed, THEME.goldRgb);
    });
    return;
  }
  const t = TRIGGER_TONES[o.trigger];
  const hold = 1500;
  let burstDone = false;
  timed(at, hold, (ctx, k, now) => {
    const b = o.card();
    if (!b) return;
    const u = b.w / 100;
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const foot = { x: c.x, y: b.y + b.h * 0.92 };
    if (!burstDone) {
      burstDone = true;
      motes(t, foot.x, foot.y, 22, u, o.seed);
    }
    const intro = ease.out(Math.min(1, k * 4));
    const fade = clamp01((k - 0.7) / 0.3);
    magicCircle(ctx, foot, b.w * 1.1, intro, fade, now, t, o.seed);
    glow(ctx, c, b.w * 1.1, t.glow, 0.45 * (1 - k));
    if (k < 0.35) starburst(ctx, c, b.w * 1.5, 14, o.seed, k / 0.35, t);
    if (k < 0.3) focusLines(ctx, c, b.w * 0.7, b.w * 3, 30, o.seed, Math.floor(now / 50), t, 0.7 * (1 - k / 0.3));
    switch (o.trigger) {
      case "Critical":
        solarCore(ctx, c, b.w * 1.2, Math.min(1, k * 2), THEME.solarRgb);
        eclipse(ctx, { x: c.x, y: b.y - b.h * 0.2 }, b.w * 0.28, Math.sin(Math.PI * Math.min(1, k * 1.3)), now, o.seed);
        break;
      case "Heal":
      case "Stand":
        risingPillars(ctx, foot, b.w * 1.1, intro * (1 - fade), now, t, o.seed);
        break;
      case "Draw":
        engravingWave(ctx, foot, b.w * 1.8, Math.min(1, k * 1.5), o.seed, THEME.cyanRgb);
        break;
      case "Front":
        engravingWave(ctx, foot, b.w * 3.2, Math.min(1, k * 1.2), o.seed, THEME.goldRgb);
        break;
    }
  });
}
