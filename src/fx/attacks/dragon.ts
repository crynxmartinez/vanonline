// Dragon Empire · ember: a twisting flame ribbon with tongues that change shape.
import { burst } from "../particles";
import { hash, jag, rng } from "../rng";
import { center } from "../layer";
import { along, glow, inked, type Pt, type Signature } from "../signature";

/** A flame tongue rising from `base` along angle `a`; its outline re-seeds every ~50 ms. */
function tongue(base: Pt, a: number, len: number, width: number, seed: number, frame: number) {
  const p = new Path2D();
  const n = 6;
  const left: Pt[] = [], right: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const w = width * (1 - k) * (0.8 + 0.4 * jag(seed, frame, i));
    const mid = along(base, a + jag(seed, frame, i + 20) * 0.25 * k, len * k);
    left.push(along(mid, a - Math.PI / 2, w));
    right.push(along(mid, a + Math.PI / 2, w));
  }
  p.moveTo(left[0].x, left[0].y);
  for (const q of left) p.lineTo(q.x, q.y);
  for (const q of right.reverse()) p.lineTo(q.x, q.y);
  p.closePath();
  return p;
}

export const dragon: Signature = {
  nation: "Dragon Empire",
  gather(ctx, at, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const frame = Math.floor(now / 50);
    const base = { x: at.x + at.w / 2, y: at.y + at.h * 0.95 };
    for (let i = 0; i < 5; i++) {
      const x = { x: base.x + (i - 2) * at.w * 0.2, y: base.y };
      const len = (34 + 18 * Math.abs(jag(f.seed, frame, i))) * u * k;
      inked(ctx, tongue(x, -Math.PI / 2, len, 9 * u * k, f.seed + i, frame), t.mid, t.ink, 1.4 * u);
      ctx.fillStyle = t.lit;
      ctx.fill(tongue(x, -Math.PI / 2, len * 0.6, 5 * u * k, f.seed + i + 9, frame));
    }
    glow(ctx, base, 50 * u * k, t.glow, 0.35 * k);
  },
  travel(ctx, from, to, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const frame = Math.floor(now / 50);
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const tipK = k, tailK = Math.max(0, k - 0.45);
    const pts: Pt[] = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const s = tailK + (tipK - tailK) * (i / n);
      const p = { x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s };
      const twist = Math.sin(s * 14 - now / 70) * 12 * u * (1 - i / n) + jag(f.seed, frame, i) * 3 * u;
      pts.push(along(p, a + Math.PI / 2, twist));
    }
    const ribbon = (w: number) => {
      const p = new Path2D();
      const l = pts.map((q, i) => along(q, a - Math.PI / 2, w * (0.25 + 0.75 * (i / n))));
      const r = pts.map((q, i) => along(q, a + Math.PI / 2, w * (0.25 + 0.75 * (i / n))));
      p.moveTo(l[0].x, l[0].y);
      l.forEach((q) => p.lineTo(q.x, q.y));
      r.reverse().forEach((q) => p.lineTo(q.x, q.y));
      p.closePath();
      return p;
    };
    inked(ctx, ribbon(14 * u), t.dark, t.ink, 1.8 * u);
    ctx.fillStyle = t.mid; ctx.fill(ribbon(9 * u));
    ctx.fillStyle = t.lit; ctx.fill(ribbon(4.5 * u));
    const head = pts[pts.length - 1];
    for (let i = 0; i < 3; i++)
      inked(ctx, tongue(head, a + Math.PI + (i - 1) * 0.5, 22 * u, 7 * u, f.seed + 40 + i, frame), t.mid, t.ink, 1.2 * u);
    glow(ctx, head, 30 * u, t.glow, 0.85);
    ctx.fillStyle = t.hi;
    ctx.beginPath(); ctx.arc(head.x, head.y, 6 * u, 0, Math.PI * 2); ctx.fill();
  },
  debris(f, at, dir, floor) {
    const r = rng(hash(f.seed, 21));
    const u = f.u * f.scale;
    return [
      ...burst(r, 18 * f.scale, { kind: "ember", x: at.x, y: at.y, tones: f.tones, g: 520 * u, drag: 1.2, floor }, {
        dir: -Math.PI / 2, spread: 2.8, speed: [160 * u, 460 * u], life: [0.7, 1.3], size: [1.5 * u, 3 * u],
      }),
      ...burst(r, 12 * f.scale, { kind: "spark", x: at.x, y: at.y, tones: f.tones, drag: 2.4 }, {
        dir, spread: 2.4, speed: [300 * u, 640 * u], life: [0.18, 0.4], size: [1.5 * u, 3 * u],
      }),
      ...burst(r, 6, { kind: "smoke", x: at.x, y: at.y, tones: f.tones, g: -50 * u, drag: 2, grow: 30 * u }, {
        spread: Math.PI * 2, speed: [20 * u, 70 * u], life: [0.8, 1.3], size: [8 * u, 14 * u],
      }),
    ];
  },
  flash(ctx, at, _dir, k, f) {
    const t = f.tones, u = f.u * f.scale;
    const frame = Math.floor(k * 8);
    ctx.save();
    ctx.globalAlpha = 1 - k;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + jag(f.seed, frame, i) * 0.2;
      inked(ctx, tongue(at, a, (40 + 30 * k) * u, 10 * u, f.seed + i, frame), i % 2 ? t.mid : t.lit, t.ink, 1.2 * u);
    }
    ctx.restore();
    glow(ctx, at, 80 * u * (0.5 + k * 0.6), t.glow, 0.75 * (1 - k));
  },
  decal(ctx, at, k, f) {
    const u = f.u * f.scale;
    const a = k < 0.75 ? 1 : (1 - k) / 0.25;
    const p = new Path2D();
    for (let i = 0; i <= 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const rr = (26 + 8 * jag(f.seed, 3, i)) * u;
      const q = { x: at.x + Math.cos(ang) * rr, y: at.y + Math.sin(ang) * rr * 0.4 };
      i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y);
    }
    p.closePath();
    ctx.save();
    ctx.globalAlpha = 0.55 * a;
    ctx.fillStyle = f.tones.ink;
    ctx.fill(p);
    ctx.globalAlpha = 0.6 * a * (1 - k);
    ctx.lineWidth = 2 * u;
    ctx.strokeStyle = f.tones.lit;
    ctx.stroke(p);
    ctx.restore();
  },
  shield(ctx, box, form, crack, now, f) {
    const t = f.tones, u = f.u;
    const c = center(box);
    ctx.save();
    ctx.globalAlpha = 0.72 * form * (1 - crack);
    // Three overlapping heat panels, each wavering on its own phase.
    for (let i = 0; i < 3; i++) {
      const w = box.w * 0.38, h = box.h * 0.82 * form;
      const x = c.x + (i - 1) * w * 0.62 - w / 2 + Math.sin(now / 90 + i * 2) * 2 * u;
      const y = c.y - h / 2 + Math.sin(now / 120 + i) * 2 * u;
      ctx.fillStyle = i === 1 ? "rgba(255,170,80,0.38)" : "rgba(226,80,26,0.3)";
      ctx.fillRect(x, y, w, h);
      ctx.lineWidth = 1.5 * u; ctx.strokeStyle = t.lit; ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "rgba(255,240,176,0.5)";
      ctx.fillRect(x + 2 * u, y + 2 * u, w - 4 * u, 3 * u);
    }
    ctx.restore();
  },
};
