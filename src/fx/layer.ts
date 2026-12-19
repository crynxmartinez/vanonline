// One shared effects canvas floating over the battlefield.
// It lives on <body> so board redraws never cut a fading effect short,
// follows the arena's rectangle every frame, and stops its loop when idle.
import { admit, drawParticle, step, type Particle } from "./particles";

/** Something drawn every frame until it reports it has finished. */
export type Actor = (ctx: CanvasRenderingContext2D, now: number) => boolean;

export type Box = { x: number; y: number; w: number; h: number };
export const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

const DPR_CAP = 2;
const MAX_DT = 1 / 20;

export class FxLayer {
  canvas: HTMLCanvasElement | undefined;
  ctx: CanvasRenderingContext2D | undefined;
  readonly actors = new Set<Actor>();
  readonly particles: Particle[] = [];
  private readonly animations = new Set<Animation>();
  private readonly timers = new Set<number>();
  private frame = 0;
  private last = 0;
  private origin = { left: 0, top: 0, width: 0, height: 0 };

  /** The arena currently on screen, if any. */
  arena() {
    return document.querySelector<HTMLElement>(".arena");
  }

  /** An element's box in canvas coordinates (CSS px relative to the arena). */
  box(el: Element | null | undefined): Box | undefined {
    if (!el?.isConnected) return undefined;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return undefined;
    return { x: r.left - this.origin.left, y: r.top - this.origin.top, w: r.width, h: r.height };
  }

  size() {
    return { w: this.origin.width, h: this.origin.height };
  }

  add(actor: Actor) {
    this.actors.add(actor);
    this.wake();
  }

  emit(list: Particle[]) {
    admit(this.particles, list);
    this.wake();
  }

  /** Register a Web Animation so clear() can cancel it. */
  track(a: Animation | undefined) {
    if (!a) return;
    this.animations.add(a);
    a.finished.then(() => this.animations.delete(a), () => this.animations.delete(a));
  }

  later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  get busy() {
    return this.actors.size + this.particles.length + this.timers.size + this.animations.size > 0;
  }

  /** Remove everything at once: actors, particles, timers, camera moves and the canvas. */
  clear() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.actors.clear();
    this.particles.length = 0;
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    for (const a of this.animations) a.cancel();
    this.animations.clear();
    this.canvas?.remove();
    this.canvas = this.ctx = undefined;
  }

  private ensure(arena: HTMLElement) {
    const r = arena.getBoundingClientRect();
    if (!this.canvas) {
      const c = document.createElement("canvas");
      c.className = "fxLayer";
      c.setAttribute("aria-hidden", "true");
      Object.assign(c.style, { position: "fixed", pointerEvents: "none", zIndex: "40", left: "0", top: "0", mixBlendMode: "screen" });
      document.body.append(c);
      this.canvas = c;
      this.ctx = c.getContext("2d") ?? undefined;
    }
    const c = this.canvas;
    const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      c.style.width = r.width + "px";
      c.style.height = r.height + "px";
    }
    c.style.translate = `${r.left}px ${r.top}px`;
    this.origin = { left: r.left, top: r.top, width: r.width, height: r.height };
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = 0;
    const arena = this.arena();
    if (!arena) return this.clear();
    this.ensure(arena);
    const ctx = this.ctx;
    if (!ctx) return;
    const dt = Math.min(MAX_DT, (now - this.last) / 1000);
    this.last = now;
    ctx.clearRect(0, 0, this.origin.width, this.origin.height);
    for (const actor of [...this.actors]) if (!actor(ctx, now)) this.actors.delete(actor);
    for (let i = this.particles.length - 1; i >= 0; i--)
      if (!step(this.particles[i], dt)) this.particles.splice(i, 1);
    for (const p of this.particles) drawParticle(ctx, p);
    if (this.actors.size || this.particles.length) this.frame = requestAnimationFrame(this.tick);
    else ctx.clearRect(0, 0, this.origin.width, this.origin.height);
  };
}

/** The page's single effects layer. */
export const layer = new FxLayer();
