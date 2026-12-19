// Brandt Gate · grid: a straight mechanical beam with turning gear rings and plates.
import { burst } from "../particles";
import { hash, rng } from "../rng";
import { center } from "../layer";
import { along, glow, inked, type Pt, type Signature } from "../signature";

/** A gear outline: `teeth` square teeth around radius r. */
function gear(c: Pt, r: number, teeth: number, turn: number) {
  const p = new Path2D();
  const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    const rr = i % 4 < 2 ? r : r * 0.82;
    const q = along(c, a, rr);
    i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y);
  }
  p.closePath();
  p.moveTo(c.x + r * 0.4, c.y);
  p.arc(c.x, c.y, r * 0.4, 0, Math.PI * 2, true);
  return p;
}

export const brandt: Signature = {
  nation: "Brandt Gate",
  gather(ctx, at, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const c = center(at);
    ctx.save();
    ctx.globalAlpha = k;
    inked(ctx, gear(c, 64 * u * (0.6 + 0.4 * k), 14, now / 500), "rgba(44,138,168,0.35)", t.lit, 2 * u);
    inked(ctx, gear(c, 40 * u * k, 9, -now / 350), "rgba(111,214,239,0.3)", t.mid, 1.5 * u);
    // Targeting brackets lock onto the card.
    ctx.strokeStyle = t.hi; ctx.lineWidth = 2 * u;
    const gap = (1 - k) * 18 * u;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const x = c.x + sx * (at.w / 2 + gap), y = c.y + sy * (at.h / 2 + gap);
      ctx.beginPath(); ctx.moveTo(x - sx * 12 * u, y); ctx.lineTo(x, y); ctx.lineTo(x, y - sy * 12 * u); ctx.stroke();
    }
    ctx.restore();
  },
  travel(ctx, from, to, k, now, f) {
    const t = f.tones, u = f.u * f.scale;
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const tip = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    const len = Math.hypot(tip.x - from.x, tip.y - from.y);
    const w = 8 * u;
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(a);
    const beam = new Path2D();
    beam.rect(0, -w, len, w * 2);
    inked(ctx, beam, t.mid, t.ink, 1.6 * u);
    ctx.fillStyle = t.lit; ctx.fillRect(0, -w * 0.45, len, w * 0.9);
    ctx.fillStyle = t.hi; ctx.fillRect(0, -w * 0.15, len, w * 0.3);
    // Plate rings travel along the beam and turn as they go.
    for (let i = 0; i < 5; i++) {
      const x = ((i / 5) * len + now * 0.4 * u) % Math.max(1, len);
      const squash = Math.abs(Math.sin(now / 120 + i));
      ctx.beginPath(); ctx.ellipse(x, 0, 3 * u + squash * 3 * u, w * 1.9, 0, 0, Math.PI * 2);
      ctx.lineWidth = 2.5 * u; ctx.strokeStyle = t.ink; ctx.stroke();
      ctx.lineWidth = 1.2 * u; ctx.strokeStyle = t.lit; ctx.stroke();
    }
    ctx.restore();
    inked(ctx, gear(tip, 14 * u, 8, now / 90), t.lit, t.ink, 1.4 * u);
    glow(ctx, tip, 24 * u, t.glow, 0.8);
  },
  debris(f, at, dir, floor) {
    const r = rng(hash(f.seed, 41));
    const u = f.u * f.scale;
    return [
      ...burst(r, 10 * f.scale, { kind: "plate", x: at.x, y: at.y, tones: f.tones, g: 1100 * u, drag: 0.5, floor }, {
        dir: dir - 0.4, spread: 2.4, speed: [220 * u, 480 * u], life: [0.8, 1.3], size: [3.5 * u, 6 * u],
      }),
      ...burst(r, 10 * f.scale, { kind: "plate", x: at.x, y: at.y, tones: f.tones, g: 1100 * u, drag: 0.5, floor }, {
        dir: -Math.PI / 2, spread: 2, speed: [160 * u, 360 * u], life: [0.7, 1.1], size: [1.5 * u, 2.5 * u],
      }),
      ...burst(r, 14 * f.scale, { kind: "spark", x: at.x, y: at.y, tones: f.tones, drag: 2.5 }, {
        dir, spread: 2.6, speed: [320 * u, 700 * u], life: [0.15, 0.35], size: [1.5 * u, 2.5 * u],
      }),
    ];
  },
  flash(ctx, at, _dir, k, f) {
    const t = f.tones, u = f.u * f.scale;
    const size = 110 * u, cell = 14 * u;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.85;
    ctx.strokeStyle = t.lit;
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    for (let x = -size / 2; x <= size / 2; x += cell) { ctx.moveTo(at.x + x, at.y - size / 2); ctx.lineTo(at.x + x, at.y + size / 2); }
    for (let y = -size / 2; y <= size / 2; y += cell) { ctx.moveTo(at.x - size / 2, at.y + y); ctx.lineTo(at.x + size / 2, at.y + y); }
    ctx.save();
    ctx.beginPath(); ctx.arc(at.x, at.y, size * 0.55 * (0.3 + k), 0, Math.PI * 2); ctx.clip();
    ctx.beginPath();
    for (let x = -size / 2; x <= size / 2; x += cell) { ctx.moveTo(at.x + x, at.y - size / 2); ctx.lineTo(at.x + x, at.y + size / 2); }
    for (let y = -size / 2; y <= size / 2; y += cell) { ctx.moveTo(at.x - size / 2, at.y + y); ctx.lineTo(at.x + size / 2, at.y + y); }
    ctx.stroke();
    ctx.restore();
    ctx.lineWidth = 3 * u; ctx.strokeStyle = t.hi;
    ctx.beginPath(); ctx.arc(at.x, at.y, size * 0.6 * k + 10 * u, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    glow(ctx, at, 50 * u, t.glow, 0.6 * (1 - k));
  },
  decal(ctx, at, k, f) {
    const u = f.u * f.scale;
    ctx.save();
    ctx.globalAlpha = 0.5 * (k < 0.75 ? 1 : (1 - k) / 0.25);
    ctx.fillStyle = f.tones.ink;
    ctx.fillRect(at.x - 26 * u, at.y - 7 * u, 52 * u, 14 * u);
    ctx.fillStyle = f.tones.mid;
    for (const x of [-18, -6, 6, 18]) ctx.fillRect(at.x + x * u - 2 * u, at.y - 2 * u, 4 * u, 4 * u);
    ctx.restore();
  },
  shield(ctx, box, form, crack, now, f) {
    const t = f.tones, u = f.u;
    const c = center(box);
    const w = box.w * 1.05 * form, h = box.h * 0.82 * form;
    if (w < 1) return;
    ctx.save();
    ctx.globalAlpha = 0.85 * (1 - crack);
    ctx.fillStyle = "rgba(44,138,168,0.24)";
    ctx.fillRect(c.x - w / 2, c.y - h / 2, w, h);
    ctx.strokeStyle = t.lit;
    ctx.lineWidth = 1 * u;
    const cell = 10 * u;
    const scroll = (now / 30) % cell;
    ctx.beginPath();
    for (let x = -w / 2; x <= w / 2; x += cell) { ctx.moveTo(c.x + x, c.y - h / 2); ctx.lineTo(c.x + x, c.y + h / 2); }
    for (let y = -h / 2 + scroll; y <= h / 2; y += cell) { ctx.moveTo(c.x - w / 2, c.y + y); ctx.lineTo(c.x + w / 2, c.y + y); }
    ctx.stroke();
    ctx.lineWidth = 3 * u; ctx.strokeStyle = t.ink; ctx.strokeRect(c.x - w / 2, c.y - h / 2, w, h);
    ctx.lineWidth = 1.6 * u; ctx.strokeStyle = t.hi; ctx.strokeRect(c.x - w / 2, c.y - h / 2, w, h);
    ctx.restore();
  },
};
