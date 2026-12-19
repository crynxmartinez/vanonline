// The contract every nation's attack signature implements, plus shared drawing helpers.
import type { Box } from "./layer";
import type { Particle } from "./particles";
import { rgba, type Nation, type Tones } from "./palettes";
import type { Rng } from "./rng";

export type Pt = { x: number; y: number };
export type Ctx = CanvasRenderingContext2D;

/** Per-attack drawing context. Everything cosmetic derives from `seed`. */
export type Fx = {
  seed: number;
  r: Rng;
  /** Size unit in px: one card width / 100. Keeps effects proportional on every screen. */
  u: number;
  tones: Tones;
  /** Persona attacks with a grade 3 use 1.3. */
  scale: number;
};

export type Signature = {
  nation: Nation;
  /** Energy gathering at the attacker during the wind-up. k runs 0 → 1. */
  gather(ctx: Ctx, at: Box, k: number, now: number, f: Fx): void;
  /** The travelling object from `from` to `to`. k runs 0 → 1 (eased by the caller). */
  travel(ctx: Ctx, from: Pt, to: Pt, k: number, now: number, f: Fx): void;
  /** Debris for a landed hit, aimed along `dir` (radians). */
  debris(f: Fx, at: Pt, dir: number, floor: number): Particle[];
  /** The impact burst shape. k runs 0 → 1 over about 320 ms. */
  flash(ctx: Ctx, at: Pt, dir: number, k: number, f: Fx): void;
  /** Aftermath mark under the hit circle. k runs 0 → 1 over about 3 s. */
  decal(ctx: Ctx, at: Pt, k: number, f: Fx): void;
  /** The guard panel on the Guardian circle. form 0 → 1 builds it; crack 0 → 1 breaks it. */
  shield(ctx: Ctx, box: Box, form: number, crack: number, now: number, f: Fx): void;
};

export const ease = {
  out: (k: number) => 1 - (1 - k) ** 3,
  in: (k: number) => k * k * k,
  inOut: (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2),
};
export const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const mix = (a: Pt, b: Pt, k: number): Pt => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });

/** A soft light. Only for real light sources (cores, flashes, sparks). */
export function glow(ctx: Ctx, at: Pt, radius: number, rgb: string, alpha: number) {
  if (radius <= 0 || alpha <= 0) return;
  const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius);
  g.addColorStop(0, rgba(rgb, alpha));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Fill a closed path as hologram light: a soft bloom, a translucent body and a thin bright edge. */
export function inked(ctx: Ctx, path: Path2D, fill: string, halo: string, width = 1.5) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineWidth = width * 5;
  ctx.strokeStyle = halo;
  ctx.stroke(path);
  ctx.globalAlpha *= 0.8;
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.globalAlpha /= 0.8;
  ctx.lineWidth = Math.max(0.8, width * 0.6);
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.stroke(path);
  ctx.restore();
}

export function poly(pts: Pt[]) {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)));
  p.closePath();
  return p;
}

/** A point `d` along angle `a` from `o`. */
export const along = (o: Pt, a: number, d: number): Pt => ({ x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d });

/** Hexagon points around a centre. */
export function hex(c: Pt, rx: number, ry: number, turn = 0): Pt[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = turn + (i * Math.PI) / 3 + Math.PI / 6;
    return { x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry };
  });
}
