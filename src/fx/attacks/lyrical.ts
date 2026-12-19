// Lyrical Monasterio · stage: expanding sound-wave rings that carry notes.
import { burst } from "../particles";
import { hash, rng } from "../rng";
import { center } from "../layer";
import { along, glow, type Signature } from "../signature";

export const lyrical: Signature = {
  nation: "Lyrical Monasterio",
  gather(ctx, at, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const c = center(at);
    // A spotlight cone from above and rings pulsing out from the card.
    ctx.save();
    ctx.globalAlpha = 0.22 * k;
    ctx.fillStyle = t.hi;
    ctx.beginPath();
    ctx.moveTo(c.x - 10 * u, at.y - 120 * u);
    ctx.lineTo(c.x + 10 * u, at.y - 120 * u);
    ctx.lineTo(c.x + at.w * 0.7, at.y + at.h);
    ctx.lineTo(c.x - at.w * 0.7, at.y + at.h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const rk = ((now / 600 + i / 3) % 1);
      ctx.save();
      ctx.globalAlpha = (1 - rk) * k;
      ctx.lineWidth = 2.5 * u; ctx.strokeStyle = t.lit;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, (30 + rk * 50) * u, (12 + rk * 20) * u, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  },
  travel(ctx, from, to, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const tip = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    // Wave fronts: arcs facing the target, widening as they travel.
    for (let i = 0; i < 4; i++) {
      const back = i * 18 * u;
      const c = along(tip, a + Math.PI, back);
      const r = (14 + i * 7) * u;
      ctx.save();
      ctx.globalAlpha = 1 - i * 0.2;
      ctx.lineCap = "round";
      ctx.lineWidth = 5 * u; ctx.strokeStyle = t.ink;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, a - 0.9, a + 0.9); ctx.stroke();
      ctx.lineWidth = 3 * u; ctx.strokeStyle = i % 2 ? t.mid : t.lit;
      ctx.stroke();
      ctx.restore();
    }
    // Notes ride the waves, bobbing on their own phase.
    for (let i = 0; i < 3; i++) {
      const p = along(along(tip, a + Math.PI, (10 + i * 22) * u), a + Math.PI / 2, Math.sin(now / 90 + i * 2) * 14 * u);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = t.hi; ctx.strokeStyle = t.ink; ctx.lineWidth = 1.2 * u;
      ctx.beginPath(); ctx.ellipse(0, 4 * u, 4 * u, 3 * u, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3.5 * u, 3 * u); ctx.lineTo(3.5 * u, -9 * u); ctx.lineWidth = 2 * u; ctx.stroke();
      ctx.restore();
    }
    glow(ctx, tip, 22 * u, t.glow, 0.7);
  },
  debris(f, at, dir, _floor) {
    const r = rng(hash(f.seed, 61));
    const u = f.u * f.scale;
    return [
      ...burst(r, 10 * f.scale, { kind: "note", x: at.x, y: at.y, tones: f.tones, g: -70 * u, drag: 1.8 }, {
        spread: Math.PI * 2, speed: [60 * u, 200 * u], life: [0.9, 1.4], size: [4 * u, 6 * u],
      }),
      ...burst(r, 16 * f.scale, { kind: "mote", x: at.x, y: at.y, tones: f.tones, drag: 2.2 }, {
        dir, spread: Math.PI * 2, speed: [120 * u, 360 * u], life: [0.4, 0.8], size: [1.2 * u, 2.5 * u],
      }),
    ];
  },
  flash(ctx, at, _dir, k, f) {
    const t = f.tones, u = f.u * f.scale;
    // Spotlight pop: a four-point sparkle and a ring shockwave.
    const s = 50 * u * (0.5 + k) * (1 - k * 0.4);
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = t.hi; ctx.strokeStyle = t.mid; ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const p = along(at, (i / 8) * Math.PI * 2, i % 2 ? s * 0.18 : s);
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 4 * u * (1 - k); ctx.strokeStyle = t.lit;
    ctx.beginPath(); ctx.ellipse(at.x, at.y, 90 * u * k + 8 * u, 36 * u * k + 4 * u, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    glow(ctx, at, 60 * u, t.glow, 0.6 * (1 - k));
  },
  decal(ctx, at, k, f) {
    const u = f.u * f.scale;
    ctx.save();
    ctx.globalAlpha = 0.35 * (k < 0.7 ? 1 : (1 - k) / 0.3);
    ctx.strokeStyle = f.tones.mid; ctx.lineWidth = 2 * u;
    for (const r of [16, 26]) {
      ctx.beginPath(); ctx.ellipse(at.x, at.y, r * u, r * 0.35 * u, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  },
  shield(ctx, box, form, crack, now, f) {
    const t = f.tones, u = f.u;
    const c = center(box);
    ctx.save();
    ctx.globalAlpha = 0.85 * form * (1 - crack);
    for (let i = 0; i < 3; i++) {
      const pulse = 1 + 0.04 * Math.sin(now / 120 + i);
      const rx = box.w * (0.42 + i * 0.12) * form * pulse, ry = box.h * (0.3 + i * 0.09) * form * pulse;
      ctx.fillStyle = `rgba(214,90,168,${0.12 - i * 0.03})`;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.5 * u; ctx.strokeStyle = i === 1 ? t.lit : t.mid; ctx.stroke();
    }
    ctx.restore();
  },
};
