// Dark States · shadow: a three-slash claw that tears the air with jagged edges.
import { burst } from "../particles";
import { hash, jag, rng } from "../rng";
import { center } from "../layer";
import { along, glow, inked, type Pt, type Signature } from "../signature";

/** One claw gash: a curved crescent from `a` to `b` with re-seeded jagged edges. */
function gash(a: Pt, b: Pt, width: number, bend: number, seed: number, frame: number) {
  const n = 10;
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const top: Pt[] = [], bot: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const base = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    const mid = along(base, ang + Math.PI / 2, Math.sin(k * Math.PI) * bend);
    const w = Math.sin(k * Math.PI) * width;
    top.push(along(mid, ang - Math.PI / 2, w * (1 + 0.35 * jag(seed, frame, i))));
    bot.push(along(mid, ang + Math.PI / 2, w * 0.4 * (1 + 0.35 * jag(seed, frame, i + 30))));
  }
  const p = new Path2D();
  p.moveTo(top[0].x, top[0].y);
  top.forEach((q) => p.lineTo(q.x, q.y));
  bot.reverse().forEach((q) => p.lineTo(q.x, q.y));
  p.closePath();
  return p;
}

function claw(ctx: CanvasRenderingContext2D, at: Pt, dir: number, len: number, reveal: number, u: number, seed: number, frame: number, tones: { ink: string; dark: string; mid: string; lit: string; hi: string }) {
  for (let i = -1; i <= 1; i++) {
    const off = along(at, dir + Math.PI / 2, i * 16 * u);
    const a = along(off, dir - 0.9, len / 2), b = along(off, dir - 0.9 + Math.PI, len / 2);
    const end = { x: a.x + (b.x - a.x) * reveal, y: a.y + (b.y - a.y) * reveal };
    const p = gash(a, end, 7 * u, 10 * u, seed + i, frame);
    inked(ctx, p, tones.dark, tones.ink, 1.6 * u);
    ctx.save(); ctx.clip(p);
    ctx.strokeStyle = tones.lit; ctx.lineWidth = 2 * u;
    ctx.stroke(gash(a, end, 3 * u, 10 * u, seed + i + 9, frame));
    ctx.restore();
  }
}

export const dark: Signature = {
  nation: "Dark States",
  gather(ctx, at, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const c = center(at);
    const frame = Math.floor(now / 60);
    // A ring of jagged shadow spikes leaning inward.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + now / 1400;
      const r0 = 58 * u, len = (14 + 10 * Math.abs(jag(f.seed, frame, i))) * u * k;
      const base = along(c, a, r0);
      const tip = along(c, a, r0 - len);
      const p = new Path2D();
      const l = along(base, a + Math.PI / 2, 5 * u), r = along(base, a - Math.PI / 2, 5 * u);
      p.moveTo(l.x, l.y); p.lineTo(tip.x, tip.y); p.lineTo(r.x, r.y); p.closePath();
      inked(ctx, p, i % 2 ? t.dark : t.mid, t.ink, 1.2 * u);
    }
    glow(ctx, c, 46 * u * k, t.glow, 0.25 * k);
  },
  travel(ctx, from, to, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const frame = Math.floor(now / 50);
    const dir = Math.atan2(to.y - from.y, to.x - from.x);
    const at = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    // A shadow comet carries the claw; it rakes open as it arrives.
    for (let i = 1; i <= 4; i++) {
      const p = along(at, dir + Math.PI, i * 10 * u);
      ctx.fillStyle = `rgba(42,20,70,${0.5 - i * 0.1})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, (12 - i * 2) * u, 0, Math.PI * 2); ctx.fill();
    }
    claw(ctx, at, dir, 46 * u, Math.min(1, 0.35 + k * 0.65), u, f.seed, frame, t);
    glow(ctx, at, 22 * u, t.glow, 0.5);
  },
  debris(f, at, dir, floor) {
    const r = rng(hash(f.seed, 31));
    const u = f.u * f.scale;
    return [
      ...burst(r, 12 * f.scale, { kind: "smoke", x: at.x, y: at.y, tones: f.tones, g: -40 * u, drag: 2.2, grow: 36 * u }, {
        spread: Math.PI * 2, speed: [40 * u, 150 * u], life: [0.8, 1.4], size: [9 * u, 16 * u],
      }),
      ...burst(r, 12 * f.scale, { kind: "shard", x: at.x, y: at.y, tones: f.tones, g: 900 * u, drag: 0.6, floor }, {
        dir, spread: 2.2, speed: [200 * u, 480 * u], life: [0.6, 1.1], size: [3 * u, 6 * u],
      }),
      ...burst(r, 8, { kind: "spark", x: at.x, y: at.y, tones: f.tones, drag: 3 }, {
        dir, spread: 1.8, speed: [260 * u, 520 * u], life: [0.15, 0.35], size: [1.5 * u, 2.5 * u],
      }),
    ];
  },
  flash(ctx, at, dir, k, f) {
    const u = f.u * f.scale;
    ctx.save();
    ctx.globalAlpha = 1 - k * k;
    claw(ctx, at, dir, 86 * u * (0.8 + 0.3 * k), Math.min(1, k * 3), u, f.seed + 5, Math.floor(k * 10), f.tones);
    ctx.restore();
    glow(ctx, at, 56 * u, f.tones.glow, 0.5 * (1 - k));
  },
  decal(ctx, at, k, f) {
    const u = f.u * f.scale;
    ctx.save();
    ctx.globalAlpha = 0.5 * (k < 0.75 ? 1 : (1 - k) / 0.25);
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = f.tones.ink;
      const o = { x: at.x + i * 14 * u, y: at.y };
      ctx.fill(gash(along(o, -0.4, -22 * u), along(o, -0.4, 22 * u), 3 * u, 3 * u, f.seed + i, 0));
    }
    ctx.restore();
  },
  shield(ctx, box, form, crack, _now, f) {
    const t = f.tones, u = f.u;
    const c = center(box);
    const w = box.w * 0.9 * form, h = box.h * 0.78 * form;
    if (w < 1) return;
    ctx.save();
    ctx.globalAlpha = 0.8 * (1 - crack);
    // Two angled glass panes with a fixed crack pattern that spreads on impact.
    for (const s of [-1, 1]) {
      const x = c.x + s * w * 0.18;
      const p = new Path2D();
      p.moveTo(x - w * 0.3, c.y - h / 2 + s * 6 * u);
      p.lineTo(x + w * 0.3, c.y - h / 2 - s * 6 * u);
      p.lineTo(x + w * 0.3, c.y + h / 2 - s * 6 * u);
      p.lineTo(x - w * 0.3, c.y + h / 2 + s * 6 * u);
      p.closePath();
      ctx.fillStyle = "rgba(90,42,142,0.32)";
      ctx.fill(p);
      ctx.lineWidth = 2 * u; ctx.strokeStyle = t.lit; ctx.stroke(p);
    }
    ctx.strokeStyle = t.hi; ctx.lineWidth = 1 * u;
    const spread = 0.35 + crack * 0.65;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      let p = c;
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      for (let j = 1; j <= 3; j++) {
        p = along(p, a + jag(f.seed, 1, i * 4 + j) * 0.5, (h / 6) * spread);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
};
