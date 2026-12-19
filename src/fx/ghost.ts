// Afterimages cut from a card's own art, tinted in the nation's colour.
// Baked once per attack into a small offscreen canvas, never a drawn stand-in.
import type { Box } from "./layer";

const MAX_SIDE = 220;

/** Tinted copy of the card art inside `el`, or undefined when the art is not loaded. */
export function bakeGhost(el: Element | null | undefined, rgb: string): HTMLCanvasElement | undefined {
  const img = el?.querySelector<HTMLImageElement>("img.artLayer");
  if (!img?.complete || !img.naturalWidth) return undefined;
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext("2d");
  if (!ctx) return undefined;
  try {
    ctx.drawImage(img, 0, 0, c.width, c.height);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = `rgba(${rgb},0.55)`;
    ctx.fillRect(0, 0, c.width, c.height);
  } catch {
    return undefined;
  }
  return c;
}

/** Draw a ghost into the box the art occupied, faded by `alpha`. */
export function drawGhost(ctx: CanvasRenderingContext2D, ghost: HTMLCanvasElement, box: Box, alpha: number) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(ghost, box.x, box.y, box.w, box.h);
  ctx.restore();
}
