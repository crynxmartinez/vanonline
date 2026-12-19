// Stoicheia · tide: a curling wave-vine whip shedding leaves and droplets.
import { burst } from "../particles";
import { hash, noise, rng } from "../rng";
import { center } from "../layer";
import { along, glow, inked, type Pt, type Signature } from "../signature";

const leaf = (c: Pt, a: number, len: number) => {
  const p = new Path2D();
  const tip = along(c, a, len);
  const l = along(along(c, a, len / 2), a - Math.PI / 2, len * 0.32);
  const r = along(along(c, a, len / 2), a + Math.PI / 2, len * 0.32);
  p.moveTo(c.x, c.y);
  p.quadraticCurveTo(l.x, l.y, tip.x, tip.y);
  p.quadraticCurveTo(r.x, r.y, c.x, c.y);
  p.closePath();
  return p;
};

/** Points of the whip from `from` toward `to`, curling at the head. */
function whip(from: Pt, to: Pt, k: number, now: number): Pt[] {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const pts: Pt[] = [];
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * k;
    const base = { x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s };
    const sway = Math.sin(s * 9 - now / 110) * 16 * (1 - s) * (i / n);
    pts.push(along(base, a + Math.PI / 2, sway));
  }
  return pts;
}

export const stoicheia: Signature = {
  nation: "Stoicheia",
  gather(ctx, at, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const c = center(at);
    // Leaves and droplets spiral in around the card.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + now / 420;
      const r = (70 - 20 * k) * u;
      const p = along(c, a, r);
      if (i % 3 === 0) {
        ctx.fillStyle = t.lit; ctx.strokeStyle = t.ink; ctx.lineWidth = 1 * u;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.5 * u * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else inked(ctx, leaf(p, a + Math.PI / 2, 14 * u * k), i % 2 ? t.mid : t.lit, t.ink, 1 * u);
    }
    glow(ctx, c, 40 * u * k, t.glow, 0.25 * k);
  },
  travel(ctx, from, to, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const pts = whip(from, to, k, now);
    const stroke = (w: number, color: string) => {
      ctx.beginPath();
      pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
    };
    stroke(13 * u, t.ink);
    stroke(10 * u, t.dark);
    stroke(6 * u, t.mid);
    stroke(2.5 * u, t.lit);
    // Leaves peel off the whip and trail behind it.
    for (let i = 3; i < pts.length; i += 3) {
      const q = pts[i];
      const a = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x) + (i % 2 ? 1 : -1) * 1.1;
      const drift = noise(f.seed, i) * 10 * u * k;
      inked(ctx, leaf(along(q, a, drift), a, 12 * u), t.lit, t.ink, 1 * u);
    }
    // The head curls into a wave crest.
    const head = pts[pts.length - 1];
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const crest = new Path2D();
    crest.arc(head.x, head.y, 12 * u, a - 2.4, a + 0.6);
    crest.arc(along(head, a + Math.PI, 4 * u).x, along(head, a + Math.PI, 4 * u).y, 7 * u, a + 0.6, a - 2.4, true);
    crest.closePath();
    inked(ctx, crest, t.lit, t.ink, 1.4 * u);
    glow(ctx, head, 20 * u, t.glow, 0.6);
  },
  debris(f, at, _dir, floor) {
    const r = rng(hash(f.seed, 51));
    const u = f.u * f.scale;
    return [
      ...burst(r, 16 * f.scale, { kind: "drop", x: at.x, y: at.y, tones: f.tones, g: 900 * u, drag: 0.6, floor }, {
        dir: -Math.PI / 2, spread: 2.2, speed: [220 * u, 520 * u], life: [0.6, 1], size: [2.5 * u, 4 * u],
      }),
      ...burst(r, 12 * f.scale, { kind: "petal", x: at.x, y: at.y, tones: f.tones, g: 90 * u, drag: 2.4, floor }, {
        spread: Math.PI * 2, speed: [80 * u, 240 * u], life: [1, 1.6], size: [3.5 * u, 5.5 * u],
      }),
    ];
  },
  flash(ctx, at, _dir, k, f) {
    const t = f.tones, u = f.u * f.scale;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    // A splash crown: droplet spikes rising in a ring.
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI + (i / 8) * Math.PI;
      const base = along(at, a, 18 * u);
      const len = (26 + 14 * noise(f.seed, i)) * u * Math.sin(Math.PI * Math.min(1, k * 1.4));
      inked(ctx, leaf(base, a, Math.max(1, len)), i % 2 ? t.mid : t.lit, t.ink, 1.2 * u);
    }
    ctx.lineWidth = 3 * u; ctx.strokeStyle = t.lit;
    ctx.beginPath(); ctx.ellipse(at.x, at.y + 10 * u, 60 * u * k + 10 * u, 18 * u * k + 4 * u, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  },
  decal(ctx, at, k, f) {
    const u = f.u * f.scale;
    ctx.save();
    ctx.globalAlpha = 0.4 * (k < 0.7 ? 1 : (1 - k) / 0.3);
    ctx.fillStyle = f.tones.dark;
    ctx.beginPath(); ctx.ellipse(at.x, at.y, 34 * u, 11 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = f.tones.mid;
    ctx.beginPath(); ctx.ellipse(at.x - 6 * u, at.y - 2 * u, 18 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },
  shield(ctx, box, form, crack, _now, f) {
    const t = f.tones, u = f.u;
    const c = center(box);
    const w = box.w * 0.95 * form, h = box.h * 0.8 * form;
    if (w < 1) return;
    ctx.save();
    ctx.globalAlpha = 0.8 * (1 - crack);
    // Overlapping leaf scales, row by row.
    const sw = 16 * u, sh = 12 * u;
    for (let row = 0; row * sh * 0.7 < h; row++) {
      for (let col = 0; col * sw < w + sw; col++) {
        const x = c.x - w / 2 + col * sw + (row % 2 ? sw / 2 : 0);
        const y = c.y - h / 2 + row * sh * 0.7;
        if (x > c.x + w / 2) continue;
        const p = new Path2D();
        p.ellipse(x, y, sw * 0.55, sh * 0.6, 0, 0, Math.PI);
        p.closePath();
        ctx.fillStyle = (row + col) % 2 ? "rgba(42,154,98,0.45)" : "rgba(127,214,154,0.4)";
        ctx.fill(p);
        ctx.lineWidth = 1 * u; ctx.strokeStyle = t.ink; ctx.stroke(p);
      }
    }
    ctx.restore();
  },
};
