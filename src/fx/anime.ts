// Anime VFX language shared by every nation: tapered strokes with white-hot
// cores, focus lines, speed streaks, starburst impact frames and sweeping slashes.
// Drawn as light in the nation's colours, so it stays inside the game's theme.
import { rgba, type Tones } from "./palettes";
import { jag, noise } from "./rng";
import { along, type Ctx, type Pt } from "./signature";

/** A wedge sharp at both ends and fattest at `bulge` (0–1) along a → b. */
export function taper(ctx: Ctx, a: Pt, b: Pt, width: number, fill: string, bulge = 0.35) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const mid = { x: a.x + (b.x - a.x) * bulge, y: a.y + (b.y - a.y) * bulge };
  const l = along(mid, ang - Math.PI / 2, width / 2), r = along(mid, ang + Math.PI / 2, width / 2);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(l.x, l.y, b.x, b.y);
  ctx.quadraticCurveTo(r.x, r.y, a.x, a.y);
  ctx.fill();
}

/** Coloured body with a white-hot core: the anime energy stroke. */
export function hotStroke(ctx: Ctx, a: Pt, b: Pt, width: number, t: Tones, alpha = 1, bulge = 0.35) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  taper(ctx, a, b, width * 1.9, rgba(t.glow, 0.35), bulge);
  taper(ctx, a, b, width, t.lit, bulge);
  taper(ctx, a, b, width * 0.42, "#ffffff", bulge);
  ctx.restore();
}

/** Focus lines converging on `c`; the pattern re-seeds every frame step. */
export function focusLines(ctx: Ctx, c: Pt, inner: number, outer: number, count: number, seed: number, frame: number, t: Tones, alpha: number) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + jag(seed, frame, i) * 0.12;
    const start = inner * (1 + 0.5 * noise(seed + frame, i));
    const w = (1.5 + 3 * noise(seed, i + 50)) * (outer / 260);
    taper(ctx, along(c, a, outer), along(c, a, start), w, i % 3 ? rgba(t.glow, 0.6) : "#ffffff", 0.2);
  }
  ctx.restore();
}

/** Speed streaks trailing behind a moving point, pointing back along `dir`. */
export function speedStreaks(ctx: Ctx, head: Pt, dir: number, len: number, count: number, spread: number, seed: number, frame: number, t: Tones) {
  for (let i = 0; i < count; i++) {
    const off = (noise(seed + frame, i) - 0.5) * spread;
    const s = along(along(head, dir + Math.PI / 2, off), dir + Math.PI, len * 0.1 * noise(seed, i + 9));
    const e = along(s, dir + Math.PI, len * (0.5 + 0.5 * noise(seed + frame, i + 20)));
    hotStroke(ctx, e, s, 2 + 3 * noise(seed, i + 30), t, 0.85, 0.75);
  }
}

/** Starburst impact frame: long uneven spikes with white cores. k runs 0 → 1. */
export function starburst(ctx: Ctx, at: Pt, size: number, spikes: number, seed: number, k: number, t: Tones) {
  const grow = k < 0.25 ? k / 0.25 : 1;
  const fade = k < 0.25 ? 1 : 1 - (k - 0.25) / 0.75;
  const frame = Math.floor(k * 12);
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 + jag(seed, frame >> 1, i) * 0.15;
    const long = i % 2 ? 0.55 : 1;
    const len = size * long * (0.6 + 0.4 * noise(seed, i)) * grow;
    hotStroke(ctx, along(at, a, size * 0.08), along(at, a, len), size * 0.09 * long, t, fade, 0.15);
  }
  // White-hot core.
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(at.x, at.y, size * 0.16 * (1 - k * 0.6), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A sweeping crescent slash across `at`, drawn in on 0 → 0.4 and fading after. */
export function slash(ctx: Ctx, at: Pt, dir: number, len: number, k: number, t: Tones, bend = 0.35) {
  const draw = Math.min(1, k / 0.4);
  const fade = k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6;
  const a = along(at, dir, -len / 2), b = along(at, dir, len / 2);
  const ctrl = along(at, dir - Math.PI / 2, len * bend);
  const n = 18, pts: Pt[] = [];
  for (let i = 0; i <= n * draw; i++) {
    const s = i / n;
    pts.push({
      x: (1 - s) ** 2 * a.x + 2 * (1 - s) * s * ctrl.x + s * s * b.x,
      y: (1 - s) ** 2 * a.y + 2 * (1 - s) * s * ctrl.y + s * s * b.y,
    });
  }
  if (pts.length < 2) return;
  const width = len * 0.07;
  ctx.save();
  ctx.globalAlpha = fade;
  for (const [w, color] of [[2, rgba(t.glow, 0.35)], [1, t.lit], [0.4, "#ffffff"]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const s = Math.sin((i / (pts.length - 1)) * Math.PI) * width * w;
      const nx = pts[Math.min(i + 1, pts.length - 1)], px = pts[Math.max(i - 1, 0)];
      const ang = Math.atan2(nx.y - px.y, nx.x - px.x) - Math.PI / 2;
      const q = along(p, ang, s);
      i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
    });
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.fill();
  }
  ctx.restore();
}
