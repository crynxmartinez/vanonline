// Celestial Eclipse theme layer shared by every nation attack.
// Midnight navy field, royal gold trim, electric cyan defense, crimson threat,
// solar orange impact, ivory highlights. Drawn as light (the layer blends with
// "screen"), so dark tones are carried by what is NOT drawn.
import { rgba, type Tones } from "./palettes";
import { jag, noise } from "./rng";
import { along, type Ctx, type Pt } from "./signature";

export const THEME = Object.freeze({
  gold: "#ffd27a",
  goldDeep: "#c8902e",
  goldRgb: "255,210,122",
  cyan: "#45edff",
  cyanRgb: "69,237,255",
  crimson: "#ff3a52",
  crimsonRgb: "255,58,82",
  solar: "#ff8a2a",
  solarRgb: "255,138,42",
  ivory: "#fff8ea",
});

/** Battlefield perspective: circles on the field are squashed ellipses. */
const FLAT = 0.42;

/** Rune glyph: a few short strokes chosen by seed, like an engraved letter. */
function rune(ctx: Ctx, at: Pt, size: number, ang: number, seed: number) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(ang);
  ctx.beginPath();
  const s = size / 2;
  ctx.moveTo(0, -s); ctx.lineTo(0, s);
  const v = Math.floor(noise(seed, 1) * 4);
  if (v === 0) { ctx.moveTo(-s * 0.6, -s * 0.4); ctx.lineTo(s * 0.6, s * 0.1); }
  if (v === 1) { ctx.moveTo(0, -s * 0.2); ctx.lineTo(s * 0.6, -s * 0.7); ctx.moveTo(0, s * 0.2); ctx.lineTo(-s * 0.6, s * 0.7); }
  if (v === 2) { ctx.moveTo(-s * 0.6, -s); ctx.lineTo(0, -s * 0.3); ctx.lineTo(s * 0.6, -s); }
  if (v === 3) { ctx.moveTo(-s * 0.5, 0); ctx.lineTo(s * 0.5, 0); ctx.moveTo(-s * 0.3, s * 0.6); ctx.lineTo(s * 0.3, s * 0.6); }
  ctx.stroke();
  ctx.restore();
}

/**
 * Gold-trimmed engraved magic circle lying on the battlefield.
 * k 0 → 1 engraves it (rings trace in, runes light one by one); fade 0 → 1 dissolves it.
 */
export function magicCircle(ctx: Ctx, c: Pt, r: number, k: number, fade: number, now: number, t: Tones, seed: number) {
  if (k <= 0 || fade >= 1) return;
  const alpha = 1 - fade;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(1, FLAT);
  ctx.globalAlpha = alpha;
  const spin = now / 2600;
  const trace = Math.PI * 2 * Math.min(1, k * 1.4);
  // Outer gold rim, double line.
  ctx.lineCap = "round";
  ctx.strokeStyle = rgba(THEME.goldRgb, 0.35);
  ctx.lineWidth = r * 0.09;
  ctx.beginPath(); ctx.arc(0, 0, r, spin, spin + trace); ctx.stroke();
  ctx.strokeStyle = THEME.gold;
  ctx.lineWidth = r * 0.018;
  ctx.beginPath(); ctx.arc(0, 0, r, spin, spin + trace); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.9, -spin, -spin + trace); ctx.stroke();
  // Rune band between the rims, lit one by one.
  ctx.strokeStyle = THEME.ivory;
  ctx.lineWidth = r * 0.014;
  const runes = 16;
  for (let i = 0; i < runes; i++) {
    if (i / runes > k * 1.2) break;
    const a = spin + (i / runes) * Math.PI * 2;
    rune(ctx, along({ x: 0, y: 0 }, a, r * 0.95), r * 0.07, a + Math.PI / 2, seed + i);
  }
  // Nation-coloured inner star: two counter-rotating triangles (a hexagram).
  if (k > 0.35) {
    const kk = Math.min(1, (k - 0.35) / 0.5);
    ctx.strokeStyle = t.lit;
    ctx.lineWidth = r * 0.02;
    for (const dir of [1, -1]) {
      ctx.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = dir * spin * 1.6 + (i / 3) * Math.PI * 2 + (dir < 0 ? Math.PI : 0);
        const p = along({ x: 0, y: 0 }, a, r * 0.72 * kk);
        i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(t.glow, 0.7);
    ctx.lineWidth = r * 0.012;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38 * kk, 0, Math.PI * 2); ctx.stroke();
    // Ticks like a celestial dial.
    for (let i = 0; i < 24; i++) {
      const a = -spin * 2 + (i / 24) * Math.PI * 2;
      const p1 = along({ x: 0, y: 0 }, a, r * 0.78), p2 = along({ x: 0, y: 0 }, a, r * (i % 6 ? 0.74 : 0.68));
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
  }
  // Light pooling up out of the engraving.
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(t.glow, 0.28 * k));
  g.addColorStop(0.7, rgba(THEME.goldRgb, 0.08 * k));
  g.addColorStop(1, rgba(THEME.goldRgb, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Light pillars rising from a circle's rim during the charge. */
export function risingPillars(ctx: Ctx, c: Pt, r: number, k: number, now: number, t: Tones, seed: number) {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + now / 2600;
    const base = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * FLAT };
    const h = r * (0.6 + 0.6 * noise(seed, i)) * k * (0.75 + 0.25 * Math.sin(now / 140 + i));
    const w = r * 0.05;
    const g = ctx.createLinearGradient(base.x, base.y, base.x, base.y - h);
    g.addColorStop(0, rgba(t.glow, 0.75));
    g.addColorStop(1, rgba(t.glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(base.x - w / 2, base.y - h, w, h);
    ctx.fillStyle = THEME.ivory;
    ctx.fillRect(base.x - w * 0.12, base.y - h * 0.8, w * 0.24, h * 0.8);
  }
}

/**
 * The eclipse: a black sun (left undrawn) ringed by a flickering solar corona,
 * with a diamond-ring flare. Used for Grade 3 awakenings and the critical hit.
 */
export function eclipse(ctx: Ctx, c: Pt, r: number, k: number, now: number, seed: number, rgb: string = THEME.solarRgb) {
  if (k <= 0) return;
  const frame = Math.floor(now / 60);
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.5);
  // Corona streamers: long uneven tongues re-seeded every few frames.
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + now / 4000;
    const len = r * (0.35 + 0.9 * noise(seed + frame, i) ** 2) * k;
    const p0 = along(c, a, r * 1.02), p1 = along(c, a + jag(seed, frame, i) * 0.06, r * 1.02 + len);
    const g = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
    g.addColorStop(0, rgba(rgb, 0.85));
    g.addColorStop(1, rgba(rgb, 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = r * (0.05 + 0.06 * noise(seed, i + 70));
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  // Blazing rim around the dark disc.
  ctx.lineWidth = r * 0.16;
  ctx.strokeStyle = rgba(rgb, 0.5);
  ctx.beginPath(); ctx.arc(c.x, c.y, r * 1.02, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = r * 0.05;
  ctx.strokeStyle = THEME.ivory;
  ctx.stroke();
  // Diamond-ring flare sliding around the rim.
  const fa = -Math.PI / 4 + k * 0.6;
  const fp = along(c, fa, r * 1.02);
  const fl = r * 0.9 * k;
  ctx.fillStyle = THEME.ivory;
  for (const [a, l] of [[0, fl], [Math.PI / 2, fl * 0.6]] as const) {
    ctx.beginPath();
    ctx.moveTo(fp.x + Math.cos(a) * l, fp.y + Math.sin(a) * l);
    ctx.lineTo(fp.x + Math.cos(a + Math.PI / 2) * r * 0.04, fp.y + Math.sin(a + Math.PI / 2) * r * 0.04);
    ctx.lineTo(fp.x - Math.cos(a) * l, fp.y - Math.sin(a) * l);
    ctx.lineTo(fp.x - Math.cos(a + Math.PI / 2) * r * 0.04, fp.y - Math.sin(a + Math.PI / 2) * r * 0.04);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(fp.x, fp.y, r * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Solar impact core: a white-hot heart inside a solar orange (or crimson) blast. */
export function solarCore(ctx: Ctx, at: Pt, size: number, k: number, rgb: string) {
  const grow = k < 0.2 ? k / 0.2 : 1;
  const fade = k < 0.2 ? 1 : 1 - (k - 0.2) / 0.8;
  const r = size * (0.5 + 0.5 * grow);
  const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
  g.addColorStop(0, `rgba(255,255,255,${fade})`);
  g.addColorStop(0.25, rgba(rgb, 0.95 * fade));
  g.addColorStop(0.6, rgba(rgb, 0.35 * fade));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(at.x, at.y, r, 0, Math.PI * 2); ctx.fill();
}

/**
 * The battlefield answers the hit: a gold engraved ring with runes ripples out
 * across the field from the impact, then fades.
 */
export function engravingWave(ctx: Ctx, at: Pt, size: number, k: number, seed: number, rgb: string = THEME.goldRgb) {
  const e = 1 - (1 - k) ** 3;
  const r = size * (0.2 + e);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(1, FLAT);
  ctx.globalAlpha = (1 - k) ** 1.4;
  ctx.strokeStyle = rgba(rgb, 0.35);
  ctx.lineWidth = size * 0.06 * (1 - k);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = THEME.gold;
  ctx.lineWidth = Math.max(1, size * 0.012);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = THEME.ivory;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    rune(ctx, along({ x: 0, y: 0 }, a, r * 0.93), size * 0.05, a + Math.PI / 2, seed + i);
  }
  ctx.restore();
}

/** Electric cyan ward with gold trim, overlaid on every nation's guard. */
export function cyanWard(ctx: Ctx, c: Pt, w: number, h: number, form: number, hitK: number, now: number) {
  if (form <= 0) return;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.globalAlpha = form;
  const rx = w * 0.62, ry = h * 0.5;
  // Facets of a crest-shaped barrier.
  const pts: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    pts.push({ x: Math.cos(a) * rx * form, y: Math.sin(a) * ry * form });
  }
  ctx.fillStyle = rgba(THEME.cyanRgb, 0.1 + 0.25 * hitK);
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rgba(THEME.cyanRgb, 0.5);
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = THEME.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Scan line sweeping the ward.
  const sy = (((now / 500) % 1) * 2 - 1) * ry * form;
  ctx.strokeStyle = rgba(THEME.cyanRgb, 0.8);
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-rx * 0.8 * form, sy); ctx.lineTo(rx * 0.8 * form, sy); ctx.stroke();
  // Impact ripple rings in cyan.
  if (hitK > 0) {
    for (let i = 0; i < 3; i++) {
      const kk = Math.min(1, hitK * 1.3 - i * 0.15);
      if (kk <= 0) continue;
      ctx.globalAlpha = form * (1 - kk);
      ctx.strokeStyle = i ? THEME.cyan : THEME.ivory;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, rx * kk, ry * kk, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}
