// Keter Sanctuary · radiance: crossing light-sword arcs and a closing halo.
import { burst } from "../particles";
import { hash, rng } from "../rng";
import { center } from "../layer";
import { along, glow, hex, inked, poly, type Signature } from "../signature";

/** A crescent blade: an outer and inner arc around `c`, opening toward `a`. */
function blade(c: { x: number; y: number }, a: number, r: number, thick: number) {
  const p = new Path2D();
  p.arc(c.x, c.y, r, a - 0.9, a + 0.9);
  p.arc(c.x + Math.cos(a) * thick, c.y + Math.sin(a) * thick, r * 0.92, a + 0.82, a - 0.82, true);
  p.closePath();
  return p;
}

export const keter: Signature = {
  nation: "Keter Sanctuary",
  gather(ctx, at, k, now, f) {
    const c = center(at);
    const t = f.tones, u = f.u * f.scale;
    const halo = { x: c.x, y: at.y - 8 * u };
    ctx.save();
    ctx.globalAlpha = k;
    ctx.lineWidth = 6 * u;
    ctx.strokeStyle = t.ink;
    ctx.beginPath(); ctx.ellipse(halo.x, halo.y, 34 * u * k, 10 * u * k, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3.5 * u;
    ctx.strokeStyle = t.lit;
    ctx.stroke();
    ctx.lineWidth = 1.2 * u;
    ctx.strokeStyle = t.hi;
    ctx.stroke();
    // Eight sigil rays turning around the card.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + now / 900;
      const inner = along(c, a, 48 * u * k), outer = along(c, a, (62 + 10 * (i % 2)) * u * k);
      ctx.strokeStyle = i % 2 ? t.mid : t.lit;
      ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(inner.x, inner.y); ctx.lineTo(outer.x, outer.y); ctx.stroke();
    }
    ctx.restore();
    glow(ctx, halo, 40 * u * k, t.glow, 0.45 * k);
  },
  travel(ctx, from, to, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const tip = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    for (const side of [-1, 1]) {
      const swing = side * (0.55 - k * 0.55);
      const c = along(tip, a + Math.PI + swing, 26 * u);
      const p = blade(c, a + swing * 0.6, 30 * u, 7 * u);
      inked(ctx, p, t.lit, t.ink, 1.6 * u);
      ctx.save(); ctx.clip(p);
      ctx.fillStyle = t.hi; ctx.fillRect(tip.x - 40 * u, tip.y - 40 * u, 80 * u, 22 * u);
      ctx.restore();
    }
    glow(ctx, tip, 26 * u, t.glow, 0.8);
    // The halo closes on the target as the blades arrive.
    const r = (1 - k) * 70 * u + 18 * u;
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.5 * k;
    ctx.strokeStyle = t.lit; ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.ellipse(to.x, to.y, r, r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  },
  debris(f, at, dir, floor) {
    const r = rng(hash(f.seed, 11));
    const u = f.u * f.scale;
    return [
      ...burst(r, 16 * f.scale, { kind: "spark", x: at.x, y: at.y, tones: f.tones, drag: 2.5 }, {
        dir, spread: 2.6, speed: [280 * u, 620 * u], life: [0.2, 0.45], size: [1.5 * u, 3 * u],
      }),
      ...burst(r, 12 * f.scale, { kind: "mote", x: at.x, y: at.y, tones: f.tones, g: -60 * u, drag: 1.5 }, {
        spread: Math.PI * 2, speed: [40 * u, 160 * u], life: [0.7, 1.2], size: [1.5 * u, 3 * u],
      }),
      ...burst(r, 8, { kind: "petal", x: at.x, y: at.y, tones: f.tones, g: 120 * u, drag: 2.2, floor }, {
        dir: -Math.PI / 2, spread: 2.4, speed: [80 * u, 220 * u], life: [0.9, 1.4], size: [3 * u, 5 * u],
      }),
    ];
  },
  flash(ctx, at, _dir, k, f) {
    const t = f.tones, u = f.u * f.scale;
    const len = 90 * u * (0.4 + k), w = 9 * u * (1 - k);
    ctx.save();
    ctx.globalAlpha = 1 - k;
    for (const a of [0, Math.PI / 2]) {
      const p = poly([along(at, a, len), along(at, a + Math.PI / 2, w), along(at, a + Math.PI, len), along(at, a - Math.PI / 2, w)]);
      inked(ctx, p, t.hi, t.mid, 1.2 * u);
    }
    ctx.restore();
    glow(ctx, at, 70 * u * (0.5 + k), t.glow, 0.7 * (1 - k));
  },
  decal(ctx, at, k, f) {
    const u = f.u * f.scale;
    const a = 0.35 * (k < 0.8 ? 1 : (1 - k) / 0.2);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = f.tones.mid;
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.moveTo(at.x - 34 * u, at.y); ctx.lineTo(at.x + 34 * u, at.y);
    ctx.moveTo(at.x, at.y - 14 * u); ctx.lineTo(at.x, at.y + 14 * u);
    ctx.stroke();
    ctx.restore();
  },
  shield(ctx, box, form, crack, _now, f) {
    const t = f.tones, u = f.u;
    const c = center(box);
    const rx = box.w * 0.62 * form, ry = box.h * 0.46 * form;
    if (rx < 1) return;
    const pts = hex(c, rx, ry);
    ctx.save();
    ctx.globalAlpha = 0.78 * (1 - crack);
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % 6];
      ctx.fillStyle = i % 2 ? "rgba(255,236,170,0.28)" : "rgba(255,250,225,0.42)";
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.closePath(); ctx.fill();
    });
    const outline = poly(pts);
    ctx.lineWidth = 3 * u; ctx.strokeStyle = t.lit; ctx.stroke(outline);
    ctx.lineWidth = 1.2 * u; ctx.strokeStyle = t.ink; ctx.stroke(outline);
    if (crack) {
      ctx.strokeStyle = t.hi; ctx.lineWidth = 1.5 * u;
      for (const p of pts) { ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(p.x, p.y); ctx.stroke(); }
    }
    ctx.restore();
  },
};
