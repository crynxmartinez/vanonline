// Choreography for one attack: wind-up, release, travel, impact and recovery.
// Driven by the combat beats in presentation.ts. Presentation only: it never
// touches rules state, and cancel() leaves no canvas, particle, timer or transform.
import { hitPause, punch, shake } from "./camera";
import { bakeGhost, drawGhost } from "./ghost";
import { center, layer, type Box } from "./layer";
import { burst } from "./particles";
import { nationOf, PALETTES, rgba } from "./palettes";
import { hash, rng } from "./rng";
import { clamp01, ease, glow, mix, type Fx, type Pt } from "./signature";
import { signatureFor } from "./attacks";
import { focusLines, slash, speedStreaks, starburst } from "./anime";
import { cyanWard, eclipse, engravingWave, magicCircle, risingPillars, solarCore, THEME } from "./celestial";

export type Outcome = "hit" | "guarded" | "perfect";

export type AttackInfo = {
  arena: HTMLElement;
  attacker: HTMLElement | null;
  target: HTMLElement | null;
  booster?: HTMLElement | null;
  interceptor?: HTMLElement | null;
  /** The guard barrier, created by the presentation once guards lock. */
  barrier: () => HTMLElement | undefined;
  nation: string | undefined;
  /** A grade 3 Persona attacking: a 1.3× version of the signature. */
  heavy: boolean;
  outcome: Outcome;
  /** Guards were present (a hit then breaks through them). */
  guarded: boolean;
  /** The defender's damage before this hit reaches 4 or more. */
  danger: boolean;
  seed: number;
  /** Screen shake preference. Zoom punch and hit pause stay on without it. */
  shake: boolean;
  reduced: boolean;
};

export type AttackFx = {
  windup(ms: number): void;
  lock(ms: number): void;
  strike(ms: number): void;
  contact(ms: number): void;
  recover(ms: number): void;
  cancel(): void;
};

const NOOP: AttackFx = { windup() {}, lock() {}, strike() {}, contact() {}, recover() {}, cancel() {} };

/** Timed actor helper: runs `draw(k)` for `ms`, k going 0 → 1. */
function timed(ms: number, draw: (ctx: CanvasRenderingContext2D, k: number, now: number) => void) {
  const start = performance.now();
  layer.add((ctx, now) => {
    const k = clamp01((now - start) / Math.max(1, ms));
    draw(ctx, k, now);
    return k < 1;
  });
}

export function createAttackFx(info: AttackInfo): AttackFx {
  if (info.reduced || !info.attacker || !info.target) return NOOP;
  const nation = nationOf(info.nation);
  const sig = signatureFor(nation);
  const tones = PALETTES[nation];
  const scale = info.heavy ? 1.3 : 1;
  const unitBox = () => layer.box(info.attacker) ?? { x: 0, y: 0, w: 100, h: 140 };
  const fx: Fx = { seed: info.seed, r: rng(info.seed), u: unitBox().w / 100, tones, scale };
  const ghost = bakeGhost(info.attacker, tones.glow);
  let wound = false;
  let from: Pt | undefined;
  let to: Pt | undefined;

  const impactPoint = (): Pt | undefined => {
    const b = info.outcome !== "hit" || info.guarded ? layer.box(info.barrier()) : undefined;
    const t = layer.box(info.target);
    if (info.outcome === "hit") return t && center(t);
    return b ? center(b) : t && center(t);
  };

  // HUD reticle on the target, in the game's compass style: thin rings,
  // tick marks and corner brackets that turn and tighten until impact.
  const reticle = () => {
    const start = performance.now();
    layer.add((ctx, now) => {
      const t = layer.box(info.target);
      if (!t) return false;
      const c = center(t);
      const k = clamp01((now - start) / 500);
      const gone = contactAt ? clamp01((now - contactAt) / 260) : 0;
      const a = ease.out(k) * (1 - gone);
      if (now - start > 6000) return false;
      const r = Math.max(t.w, t.h) * (0.95 - 0.25 * ease.out(k)) * (1 + gone * 0.4);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = tones.lit;
      ctx.lineWidth = 1.2 * fx.u;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(tones.glow, 0.45);
      ctx.setLineDash([3 * fx.u, 5 * fx.u]);
      ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.82, now / 700, now / 700 + Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = tones.hi;
      ctx.lineWidth = 1.6 * fx.u;
      for (let i = 0; i < 4; i++) {
        const ang = i * Math.PI / 2 - now / 900;
        const p1 = { x: c.x + Math.cos(ang) * r * 1.08, y: c.y + Math.sin(ang) * r * 1.08 };
        const p2 = { x: c.x + Math.cos(ang) * r * 0.9, y: c.y + Math.sin(ang) * r * 0.9 };
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
      ctx.restore();
      return gone < 1;
    });
  };

  /** Thin HUD rings expanding from the impact. */
  const hudRing = (at: Pt, size: number) =>
    timed(520, (ctx, k) => {
      ctx.save();
      for (let i = 0; i < 2; i++) {
        const kk = clamp01(k * 1.2 - i * 0.2);
        ctx.globalAlpha = (1 - kk) * 0.9;
        ctx.strokeStyle = i ? tones.lit : tones.hi;
        ctx.lineWidth = (2 - i) * fx.u + 0.6;
        ctx.beginPath();
        ctx.ellipse(at.x, at.y, size * (0.3 + kk), size * (0.3 + kk) * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    });

  function windup(ms: number) {
    if (wound) return;
    wound = true;
    reticle();
    summonCircle(ms);
    timed(ms, (ctx, k, now) => {
      const at = unitBox();
      sig.gather(ctx, at, ease.out(k), now, fx);
      const booster = layer.box(info.booster);
      if (booster && k > 0.35) {
        const kk = ease.out((k - 0.35) / 0.65);
        const a = center(booster), b = center(at);
        ctx.strokeStyle = rgba(tones.glow, 0.85);
        ctx.lineWidth = 5 * fx.u * scale;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const tip = mix(a, b, kk);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
        ctx.strokeStyle = tones.hi;
        ctx.lineWidth = 1.6 * fx.u * scale;
        ctx.stroke();
        glow(ctx, tip, 18 * fx.u * scale, tones.glow, 0.7);
      }
    });
  }

  /**
   * Celestial Eclipse wind-up: a gold engraved circle traces itself under the
   * attacker, light pillars and resonance motes rise from it, and a Grade 3
   * awakening raises an eclipse above the card. It all dissolves at impact.
   */
  function summonCircle(ms: number) {
    const start = performance.now();
    let motesAt = 0;
    layer.add((ctx, now) => {
      const at = unitBox();
      const c = { x: at.x + at.w / 2, y: at.y + at.h * 0.86 };
      const r = at.w * 0.95 * scale;
      const k = ease.out(clamp01((now - start) / Math.max(1, ms)));
      const fade = contactAt ? clamp01((now - contactAt) / 450) : 0;
      magicCircle(ctx, c, r, k, fade, now, tones, info.seed);
      if (!contactAt) risingPillars(ctx, c, r, k, now, tones, info.seed);
      if (!contactAt && now - motesAt > 70) {
        motesAt = now;
        const rr = rng(hash(info.seed, Math.floor(now / 70)));
        layer.emit(burst(rr, 3, { kind: "mote", x: c.x, y: c.y, tones, g: -160 * fx.u, drag: 1.2 }, {
          dir: -Math.PI / 2, spread: 1.6, speed: [30 * fx.u, 110 * fx.u], life: [0.6, 1.1], size: [1.2 * fx.u, 2.6 * fx.u],
        }));
      }
      if (info.heavy) {
        const sun = { x: at.x + at.w / 2, y: at.y - at.h * 0.35 };
        eclipse(ctx, sun, at.w * 0.32, k * (1 - fade), now, info.seed);
      }
      return fade < 1 && now - start < 6000;
    });
  }

  function lock(ms: number) {
    const el = info.interceptor;
    if (!el) return;
    const ally = bakeGhost(el, tones.glow);
    if (!ally) return;
    const trail: Box[] = [];
    let last = 0;
    timed(ms, (ctx, k, now) => {
      const b = layer.box(el.querySelector("img.artLayer") ?? el);
      if (b && now - last > 45) {
        trail.unshift(b);
        trail.length = Math.min(trail.length, 3);
        last = now;
      }
      trail.forEach((t, i) => drawGhost(ctx, ally, t, (0.4 - i * 0.12) * (1 - k * 0.6)));
    });
  }

  function strike(ms: number) {
    const lead = wound ? 0 : ms * 0.3;
    if (!wound) windup(lead);
    const trail: Box[] = [];
    let last = 0;
    const start = performance.now() + lead;
    layer.add((ctx, now) => {
      const k = clamp01((now - start) / Math.max(1, ms - lead));
      if (now < start) return true;
      // Release: afterimages from the card's own art follow the lunge.
      const art = layer.box(info.attacker?.querySelector("img.artLayer") ?? info.attacker);
      if (ghost && art && k < 0.75 && now - last > 40) {
        trail.unshift(art);
        trail.length = Math.min(trail.length, 3);
        last = now;
      }
      if (ghost) trail.forEach((t, i) => drawGhost(ctx, ghost, t, (0.45 - i * 0.13) * (1 - k)));
      // Travel: the nation's signature object.
      from ??= center(unitBox());
      to = impactPoint() ?? to;
      if (to && k > 0.2) {
        const kk = ease.inOut((k - 0.2) / 0.8);
        const dir = Math.atan2(to.y - from.y, to.x - from.x);
        const frame = Math.floor(now / 50);
        // Anime speed streaks behind the attack, then focus lines snapping onto the target.
        speedStreaks(ctx, mix(from, to, kk), dir, 90 * fx.u * scale, 6, 34 * fx.u * scale, info.seed, frame, tones);
        sig.travel(ctx, from, to, kk, now, fx);
        if (k > 0.55) focusLines(ctx, to, 70 * fx.u * scale, 260 * fx.u * scale, 28, info.seed, frame, tones, (k - 0.55) / 0.45 * 0.75);
      }
      return k < 1;
    });
    const barrier = info.barrier();
    if (barrier && (info.guarded || info.outcome !== "hit")) shieldActor(ms * 0.7, ms + 1400);
  }

  function shieldActor(formMs: number, holdMs: number) {
    const start = performance.now();
    layer.add((ctx, now) => {
      const b = layer.box(info.barrier()) ?? layer.box(info.target);
      if (!b) return false;
      const form = ease.out(clamp01((now - start) / formMs));
      const crack = contactAt && info.outcome === "hit" ? clamp01((now - contactAt) / 260) : 0;
      if (crack >= 1) return false;
      if (info.outcome === "perfect") {
        dome(ctx, b, form, contactAt ? clamp01((now - contactAt) / 600) : 0);
      } else {
        sig.shield(ctx, b, form, crack, now, fx);
        // Defense reads in electric cyan with gold trim, whatever the nation.
        cyanWard(ctx, center(b), b.w, b.h, form * (1 - crack), contactAt ? clamp01((now - contactAt) / 420) : 0, now);
      }
      return now - start < holdMs;
    });
  }

  function dome(ctx: CanvasRenderingContext2D, b: Box, form: number, ripple: number) {
    const c = center(b);
    const rx = b.w * 0.85 * form, ry = b.h * 0.62 * form;
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.25 * (1 - ripple);
    ctx.fillStyle = rgba(tones.glow, 0.18);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3 * fx.u;
    ctx.strokeStyle = tones.lit;
    ctx.stroke();
    ctx.lineWidth = 1.2 * fx.u;
    ctx.strokeStyle = tones.ink;
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const rk = (ripple + i / 3) % 1;
      if (!ripple) break;
      ctx.globalAlpha = (1 - rk) * 0.7;
      ctx.strokeStyle = tones.hi;
      ctx.lineWidth = 2 * fx.u;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx * (0.4 + rk * 0.6), ry * (0.4 + rk * 0.6), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  let contactAt = 0;
  function contact(ms: number) {
    contactAt = performance.now();
    const at = impactPoint() ?? to ?? center(unitBox());
    const src = from ?? center(unitBox());
    const dir = Math.atan2(at.y - src.y, at.x - src.x);
    const floor = at.y + 46 * fx.u;
    const r = rng(hash(info.seed, 7));
    const strength = scale * (info.danger ? 1.35 : 1);
    if (info.outcome === "hit") {
      hitPause(layer, info.arena, 70);
      punch(layer, info.arena, 0.022 * strength, 260);
      if (info.shake) shake(layer, info.arena, r, Math.cos(dir), Math.sin(dir), 7 * strength, 340);
      layer.emit(sig.debris(fx, at, dir, floor));
      if (info.guarded) layer.emit(shatter(r, at, dir, floor));
      // Solar orange impact (crimson when the defender is near defeat), and the
      // battlefield's engravings ripple out from the hit.
      const blast = info.danger ? THEME.crimsonRgb : THEME.solarRgb;
      timed(420, (ctx, k) => solarCore(ctx, at, 110 * fx.u * scale, k, blast));
      timed(900, (ctx, k) => engravingWave(ctx, { x: at.x, y: at.y + 30 * fx.u }, 220 * fx.u * scale, k, info.seed, info.danger ? THEME.crimsonRgb : THEME.goldRgb));
      if (info.heavy || info.danger)
        timed(700, (ctx, k, now) => eclipse(ctx, at, 46 * fx.u * scale, Math.sin(Math.PI * Math.min(1, k * 1.4)), now, info.seed + 1, blast));
      timed(320, (ctx, k) => sig.flash(ctx, at, dir, k, fx));
      hudRing(at, 120 * fx.u * scale);
      // Anime impact frame: focus lines hold for a beat, a starburst and a sweeping slash.
      timed(220, (ctx, k, now) => focusLines(ctx, at, 60 * fx.u * scale, 300 * fx.u * scale, 32, info.seed, Math.floor(now / 50), tones, 0.8 * (1 - k)));
      timed(360, (ctx, k) => starburst(ctx, at, 150 * fx.u * scale, 14, info.seed, k, tones));
      timed(420, (ctx, k) => slash(ctx, at, dir + Math.PI / 2 + 0.5, 170 * fx.u * scale, k, tones));
      const t = layer.box(info.target);
      if (t) timed(90, (ctx, k) => {
        ctx.fillStyle = rgba(tones.glow, 0.45 * (1 - k));
        ctx.fillRect(t.x, t.y, t.w, t.h);
      });
      timed(3000, (ctx, k) => sig.decal(ctx, { x: at.x, y: at.y + 8 * fx.u }, k, fx));
      if (info.danger) vignette(900);
    } else if (info.outcome === "guarded") {
      // The attack breaks on the shield: its own shards scatter back, no hit pause.
      layer.emit(shatter(r, at, dir + Math.PI, floor));
      layer.emit(burst(r, 10, { kind: "spark", x: at.x, y: at.y, tones, drag: 3 }, {
        dir: dir + Math.PI, spread: 2.2, speed: [260 * fx.u, 520 * fx.u], life: [0.18, 0.35], size: [1.5 * fx.u, 3 * fx.u],
      }));
      timed(200, (ctx, k) => glow(ctx, at, 40 * fx.u * (0.6 + k), tones.glow, 0.8 * (1 - k)));
      hudRing(at, 80 * fx.u);
      timed(700, (ctx, k) => engravingWave(ctx, { x: at.x, y: at.y + 24 * fx.u }, 150 * fx.u, k, info.seed + 2, THEME.cyanRgb));
      timed(260, (ctx, k) => starburst(ctx, at, 90 * fx.u, 10, info.seed + 3, k, tones));
      if (info.shake) shake(layer, info.arena, r, Math.cos(dir), Math.sin(dir), 3, 220);
    } else {
      // Perfect guard: the dome ripples and swallows the attack.
      timed(ms + 400, (ctx, k) => glow(ctx, at, 60 * fx.u * (1 - k * 0.5), tones.glow, 0.5 * (1 - k)));
      layer.emit(burst(r, 14, { kind: "mote", x: at.x, y: at.y, tones, g: -40 * fx.u, drag: 2 }, {
        spread: Math.PI * 2, speed: [40 * fx.u, 140 * fx.u], life: [0.5, 0.9], size: [1.5 * fx.u, 3 * fx.u],
      }));
    }
  }

  function shatter(r: ReturnType<typeof rng>, at: Pt, dir: number, floor: number) {
    return burst(r, 12, { kind: "shard", x: at.x, y: at.y, tones, g: 900 * fx.u, drag: 0.8, floor }, {
      dir, spread: 1.8, speed: [160 * fx.u, 420 * fx.u], life: [0.6, 1.1], size: [3 * fx.u, 6 * fx.u],
    });
  }

  function vignette(ms: number) {
    timed(ms, (ctx, k) => {
      const { w, h } = layer.size();
      const a = 0.4 * Math.sin(Math.PI * k);
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, "rgba(180,0,20,0)");
      g.addColorStop(1, `rgba(180,0,20,${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function recover(_ms: number) {}

  return { windup, lock, strike, contact, recover, cancel: () => layer.clear() };
}

/** Map a combat beat from battle-scene.ts onto the effect choreography. */
export function playAttackBeat(fx: AttackFx | undefined, beat: string, ms: number) {
  if (!fx) return;
  switch (beat) {
    case "lock": return fx.lock(ms);
    case "prepare": return fx.windup(ms);
    case "strike": return fx.strike(ms);
    case "contact": return fx.contact(ms);
    case "result": return fx.recover(ms);
  }
}

/** Drop every running effect at once (scene skipped, cancelled or replaced). */
export const clearFx = () => layer.clear();

/** Which impact an engine battle outcome plays. Unknown outcomes play no attack. */
export function outcomeOf(result: string | undefined): Outcome | undefined {
  switch (result) {
    case "Perfect guard": return "perfect";
    case "Blocked": return "guarded";
    case "Hit":
    case "Ally retired": return "hit";
    default: return undefined;
  }
}
