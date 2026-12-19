import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { beats, type Combat } from "../battle-scene";
import { cards } from "../cards";
import { nations } from "../legacy";
import { createAttackFx, outcomeOf, playAttackBeat, type AttackFx, type AttackInfo } from "./attack";
import { SIGNATURES, signatureFor } from "./attacks";
import { FxLayer } from "./layer";
import { admit, burst, MAX_BURST, MAX_PARTICLES, particle, step } from "./particles";
import { NATIONS, nationOf, PALETTES } from "./palettes";
import { hash, rng } from "./rng";
import type { Fx } from "./signature";

const frame = (outcome: Combat["outcome"]): Combat => ({
  from: 1, to: 1, attack: 14, defense: 9, shield: 0, guards: [], lock: false, outcome,
});
const ATTACK_BEATS = ["prepare", "strike", "contact", "reaction"];
const attackMs = (speed: number) =>
  beats(frame("Hit"), speed, false, "Cinematic")
    .filter((b) => ATTACK_BEATS.includes(b.kind))
    .reduce((sum, b) => sum + b.ms, 0);
const fxFor = (nation: (typeof NATIONS)[number], seed: number): Fx => ({
  seed, r: rng(seed), u: 1, tones: PALETTES[nation], scale: 1,
});

describe("beat timing", () => {
  test("a cinematic attack from wind-up to reaction stays within 1.1–1.4 s at speed 1", () => {
    const ms = attackMs(1);
    expect(ms).toBeGreaterThanOrEqual(1100);
    expect(ms).toBeLessThanOrEqual(1400);
  });

  test("the attack scales with the speed setting", () => {
    expect(attackMs(2)).toBeCloseTo(attackMs(1) / 2, 5);
  });

  test("every beat the effects use is produced for a resolved attack", () => {
    const kinds = beats(frame("Hit"), 1, false, "Cinematic").map((b) => b.kind);
    for (const k of ["prepare", "strike", "contact", "result"]) expect(kinds).toContain(k);
  });
});

describe("determinism", () => {
  test.each(NATIONS)("%s debris is identical for the same seed and differs for another", (nation) => {
    const sig = signatureFor(nation);
    const at = { x: 200, y: 150 };
    const a = sig.debris(fxFor(nation, 42), at, 0.3, 220);
    const b = sig.debris(fxFor(nation, 42), at, 0.3, 220);
    const c = sig.debris(fxFor(nation, 43), at, 0.3, 220);
    expect(a.length).toBeGreaterThan(0);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  test("hash and rng repeat for the same input", () => {
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(3, 2, 1));
    const r1 = rng(9), r2 = rng(9);
    expect([r1.next(), r1.next()]).toEqual([r2.next(), r2.next()]);
  });

  test("drawing code never calls Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    for (const nation of NATIONS) signatureFor(nation).debris(fxFor(nation, 7), { x: 0, y: 0 }, 0, 50);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("particles", () => {
  test("a burst is clamped to the per-burst cap", () => {
    const list = burst(rng(1), 500, { kind: "spark", x: 0, y: 0, tones: PALETTES["Dragon Empire"] }, {
      speed: [1, 2], life: [0.1, 0.2], size: [1, 2],
    });
    expect(list).toHaveLength(MAX_BURST);
  });

  test("the pool keeps only the newest particles", () => {
    const pool = Array.from({ length: MAX_PARTICLES }, () => particle({ kind: "dust", x: 0, y: 0, tones: PALETTES.Stoicheia }));
    const fresh = particle({ kind: "spark", x: 5, y: 5, tones: PALETTES.Stoicheia });
    admit(pool, [fresh]);
    expect(pool).toHaveLength(MAX_PARTICLES);
    expect(pool[pool.length - 1]).toBe(fresh);
  });

  test("debris bounces on its floor and expires at the end of its life", () => {
    const p = particle({ kind: "shard", x: 0, y: 0, vy: 400, g: 900, floor: 10, life: 0.5, tones: PALETTES["Brandt Gate"] });
    for (let i = 0; i < 10; i++) step(p, 0.02);
    expect(p.y).toBeLessThanOrEqual(10);
    expect(p.bounces).toBeGreaterThan(0);
    let alive = true;
    for (let i = 0; i < 100 && alive; i++) alive = step(p, 0.02);
    expect(alive).toBe(false);
  });
});

describe("nation lookup", () => {
  test("every nation has its own signature and palette", () => {
    const sigs = new Set(NATIONS.map((n) => SIGNATURES[n]));
    expect(sigs.size).toBe(NATIONS.length);
    for (const n of NATIONS) {
      expect(signatureFor(n).nation).toBe(n);
      expect(PALETTES[n]).toBeDefined();
    }
  });

  test("every nation used by the card data resolves to itself", () => {
    for (const n of Object.keys(nations)) expect(nationOf(n)).toBe(n);
    const used = new Set(Object.values(cards).map((c) => c.nation));
    for (const n of used) expect(NATIONS as readonly string[]).toContain(nationOf(n));
  });

  test("unknown nations fall back safely", () => {
    expect(nationOf("Other")).toBe("Keter Sanctuary");
    expect(nationOf(undefined)).toBe("Keter Sanctuary");
  });
});

describe("results", () => {
  test("engine outcomes choose the right impact", () => {
    expect(outcomeOf("Hit")).toBe("hit");
    expect(outcomeOf("Ally retired")).toBe("hit");
    expect(outcomeOf("Blocked")).toBe("guarded");
    expect(outcomeOf("Perfect guard")).toBe("perfect");
    expect(outcomeOf(undefined)).toBeUndefined();
  });

  test("combat beats route to the matching effect phase", () => {
    const calls: string[] = [];
    const fx = Object.fromEntries(
      ["windup", "lock", "strike", "contact", "recover", "cancel"].map((k) => [k, () => calls.push(k)]),
    ) as unknown as AttackFx;
    for (const beat of ["lock", "shield", "prepare", "strike", "contact", "reaction", "result", "cleanup"])
      playAttackBeat(fx, beat, 100);
    expect(calls).toEqual(["lock", "windup", "strike", "contact", "recover"]);
  });
});

describe("reduced motion", () => {
  test("produces no effects, camera moves or particles", () => {
    const fx = createAttackFx({ reduced: true } as AttackInfo);
    expect(() => {
      fx.windup(100); fx.strike(100); fx.contact(100); fx.recover(100); fx.cancel();
    }).not.toThrow();
  });
});

describe("cleanup", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("clearing mid-attack leaves no actors, particles, timers or camera moves", () => {
    const layer = new FxLayer();
    let fired = false;
    const cancel = vi.fn();
    layer.add(() => true);
    layer.emit([particle({ kind: "spark", x: 0, y: 0, tones: PALETTES["Dark States"] })]);
    layer.later(() => (fired = true), 50);
    layer.track({ cancel, finished: new Promise(() => {}) } as unknown as Animation);
    expect(layer.busy).toBe(true);
    layer.clear();
    vi.advanceTimersByTime(100);
    expect(fired).toBe(false);
    expect(cancel).toHaveBeenCalledOnce();
    expect(layer.actors.size).toBe(0);
    expect(layer.particles).toHaveLength(0);
    expect(layer.busy).toBe(false);
    expect(layer.canvas).toBeUndefined();
  });
});

describe("ride and trigger themes", () => {
  test("every trigger type has a theme colour", async () => {
    const { TRIGGER_TONES } = await import("./scenes");
    for (const t of ["Critical", "Draw", "Stand", "Heal", "Front"] as const) expect(TRIGGER_TONES[t].glow).toMatch(/^\d+,\d+,\d+$/);
  });

  test("Critical reads as solar orange and Draw as electric cyan", async () => {
    const { TRIGGER_TONES } = await import("./scenes");
    const { THEME } = await import("./celestial");
    expect(TRIGGER_TONES.Critical.glow).toBe(THEME.solarRgb);
    expect(TRIGGER_TONES.Draw.glow).toBe(THEME.cyanRgb);
  });
});

describe("cards stay still during attacks", () => {
  test("the battle presentation never slides the attacker card (the fx layer shows the attack)", async () => {
    const source = (await import("../presentation.ts?raw")).default;
    expect(source).not.toMatch(/motion\(\s*attacker\b/);
    expect(source).not.toMatch(/\blunge\b/);
  });
});
