// Physical particles in the PBRanked style: sparks, shards, plates, dust, smoke,
// motes, petals, droplets and notes, with gravity, bounce, drag and lifetimes.
import type { Rng } from "./rng";
import { rgba, type Tones } from "./palettes";

export type ParticleKind =
  | "spark" | "shard" | "plate" | "dust" | "smoke" | "mote" | "petal" | "drop" | "note" | "ember";

export type Particle = {
  kind: ParticleKind;
  x: number; y: number;
  vx: number; vy: number;
  /** Gravity in px/s². Negative rises. */
  g: number;
  drag: number;
  size: number;
  grow: number;
  spin: number;
  angle: number;
  life: number;
  age: number;
  /** Ground line for bouncing debris, in px. */
  floor: number;
  bounces: number;
  tones: Tones;
};

/** Hard cap on live particles across all effects. */
export const MAX_PARTICLES = 160;
/** Cap for a single burst. */
export const MAX_BURST = 40;

export type Spawn = Partial<Particle> & Pick<Particle, "kind" | "x" | "y" | "tones">;

export function particle(p: Spawn): Particle {
  return {
    vx: 0, vy: 0, g: 0, drag: 0, size: 4, grow: 0, spin: 0, angle: 0,
    life: 0.6, age: 0, floor: Infinity, bounces: 0, ...p,
  };
}

/** A radial burst of `count` particles (clamped to MAX_BURST), aimed around `dir` radians. */
export function burst(
  r: Rng,
  count: number,
  base: Omit<Spawn, "vx" | "vy">,
  opts: { dir?: number; spread?: number; speed: [number, number]; life: [number, number]; size: [number, number] },
): Particle[] {
  const n = Math.min(MAX_BURST, Math.max(0, Math.round(count)));
  const out: Particle[] = [];
  for (let i = 0; i < n; i++) {
    const a = (opts.dir ?? 0) + (r.next() - 0.5) * (opts.spread ?? Math.PI * 2);
    const v = r.range(...opts.speed);
    out.push(particle({
      ...base,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: r.range(...opts.life),
      size: r.range(...opts.size),
      angle: r.range(0, Math.PI * 2),
      spin: base.spin ?? r.range(-8, 8),
    }));
  }
  return out;
}

/** Advance one particle by dt seconds. Returns false once it has expired. */
export function step(p: Particle, dt: number): boolean {
  p.age += dt;
  if (p.age >= p.life) return false;
  const damp = Math.exp(-p.drag * dt);
  p.vx *= damp;
  p.vy = p.vy * damp + p.g * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.angle += p.spin * dt;
  p.size = Math.max(0.1, p.size + p.grow * dt);
  if (p.y > p.floor && p.vy > 0) {
    p.y = p.floor;
    if (p.bounces < 2) {
      p.vy *= -0.32;
      p.vx *= 0.6;
      p.spin *= 0.5;
      p.bounces++;
    } else {
      p.vy = 0;
      p.vx *= 0.8;
      p.spin = 0;
    }
  }
  return true;
}

/** Keep the newest particles when the pool would overflow. */
export function admit(pool: Particle[], incoming: Particle[]) {
  pool.push(...incoming);
  if (pool.length > MAX_PARTICLES) pool.splice(0, pool.length - MAX_PARTICLES);
}

function polygon(ctx: CanvasRenderingContext2D, pts: number[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

/** Draw one particle as hologram light; "ink" is a soft halo line. */
export function drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  const k = p.age / p.life;
  const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
  const t = p.tones;
  const s = p.size;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = fade;
  switch (p.kind) {
    case "spark": {
      const len = Math.min(26, Math.hypot(p.vx, p.vy) * 0.035) + s;
      const a = Math.atan2(p.vy, p.vx);
      ctx.rotate(a);
      ctx.strokeStyle = rgba(t.glow, fade);
      ctx.lineWidth = s * 0.9;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(0, 0); ctx.stroke();
      ctx.strokeStyle = t.hi;
      ctx.lineWidth = s * 0.4;
      ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(0, 0); ctx.stroke();
      break;
    }
    case "ember": {
      ctx.fillStyle = rgba(t.glow, 0.35 * fade);
      ctx.beginPath(); ctx.arc(0, 0, s * 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = k < 0.5 ? t.hi : t.lit;
      ctx.beginPath(); ctx.arc(0, 0, s * 0.7, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "shard": {
      ctx.rotate(p.angle);
      polygon(ctx, [-s, -s * 0.4, s * 1.1, -s * 0.2, s * 0.2, s * 0.9]);
      ctx.fillStyle = t.dark; ctx.fill();
      ctx.lineWidth = 1.2; ctx.strokeStyle = t.ink; ctx.stroke();
      polygon(ctx, [-s * 0.5, -s * 0.25, s * 0.6, -s * 0.15, 0, s * 0.35]);
      ctx.fillStyle = t.lit; ctx.fill();
      break;
    }
    case "plate": {
      ctx.rotate(p.angle);
      ctx.fillStyle = t.mid;
      ctx.fillRect(-s, -s * 0.55, s * 2, s * 1.1);
      ctx.fillStyle = t.lit;
      ctx.fillRect(-s, -s * 0.55, s * 2, s * 0.3);
      ctx.lineWidth = 1.2; ctx.strokeStyle = t.ink;
      ctx.strokeRect(-s, -s * 0.55, s * 2, s * 1.1);
      ctx.fillStyle = t.ink;
      ctx.fillRect(-s * 0.7, -s * 0.1, s * 0.25, s * 0.25);
      ctx.fillRect(s * 0.45, -s * 0.1, s * 0.25, s * 0.25);
      break;
    }
    case "dust":
    case "smoke": {
      ctx.fillStyle = p.kind === "smoke" ? t.dark : t.mid;
      ctx.globalAlpha = fade * (p.kind === "smoke" ? 0.55 : 0.35) * (1 - k * 0.5);
      ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.kind === "smoke" ? t.mid : t.lit;
      ctx.beginPath(); ctx.arc(-s * 0.25, -s * 0.25, s * 0.55, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "mote": {
      ctx.fillStyle = rgba(t.glow, 0.4 * fade);
      ctx.beginPath(); ctx.arc(0, 0, s * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = t.hi;
      ctx.beginPath(); ctx.arc(0, 0, s * 0.8, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "petal": {
      ctx.rotate(p.angle);
      ctx.scale(1, 0.45 + 0.4 * Math.abs(Math.sin(p.angle * 2)));
      ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = t.lit; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = t.ink; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.8, 0); ctx.lineTo(s * 0.8, 0);
      ctx.strokeStyle = t.mid; ctx.stroke();
      break;
    }
    case "drop": {
      const a = Math.atan2(p.vy, p.vx) - Math.PI / 2;
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, s * 1.6);
      ctx.quadraticCurveTo(s, 0, 0, -s * 0.8);
      ctx.quadraticCurveTo(-s, 0, 0, s * 1.6);
      ctx.fillStyle = t.lit; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = t.ink; ctx.stroke();
      ctx.fillStyle = t.hi;
      ctx.beginPath(); ctx.arc(-s * 0.2, 0, s * 0.25, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "note": {
      ctx.rotate(Math.sin(p.angle) * 0.4);
      ctx.fillStyle = t.lit; ctx.strokeStyle = t.ink; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, s, s * 0.7, s * 0.5, -0.4, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.6, s * 0.8); ctx.lineTo(s * 0.6, -s * 1.4);
      ctx.quadraticCurveTo(s * 1.4, -s * 0.9, s * 1.3, -s * 0.3);
      ctx.strokeStyle = t.ink; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = t.hi; ctx.lineWidth = 1; ctx.stroke();
      break;
    }
  }
  ctx.restore();
}
