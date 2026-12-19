// Holographic light palettes for each nation, matched to the game UI (navy field,
// cyan HUD, gold frames). "ink" is a soft halo line, not a black outline.
// Solid objects use these tones; only real light sources get a glow.

export type Tones = Readonly<{
  ink: string;
  dark: string;
  mid: string;
  lit: string;
  hi: string;
  /** Glow colour for light sources, as "r,g,b". */
  glow: string;
}>;

const tones = (dark: string, mid: string, lit: string, hi: string, glow: string): Tones =>
  Object.freeze({ ink: `rgba(${glow},0.4)`, dark, mid, lit, hi, glow });

export const NATIONS = [
  "Keter Sanctuary",
  "Dragon Empire",
  "Dark States",
  "Brandt Gate",
  "Stoicheia",
  "Lyrical Monasterio",
] as const;
export type Nation = (typeof NATIONS)[number];

export const PALETTES: Readonly<Record<Nation, Tones>> = Object.freeze({
  "Keter Sanctuary": tones("#8a6a2a", "#d9b25a", "#ffdb82", "#fffbe8", "255,219,130"),
  "Dragon Empire": tones("#8a2a24", "#ff686e", "#ff9834", "#fff2b0", "255,120,90"),
  "Dark States": tones("#3a2a6e", "#7a5ad8", "#b89aff", "#efe4ff", "170,140,255"),
  "Brandt Gate": tones("#1a5a7a", "#2bd8ff", "#45edff", "#e8feff", "69,237,255"),
  Stoicheia: tones("#1a6a5a", "#3ad8b0", "#83ffe6", "#e4fffb", "90,255,210"),
  "Lyrical Monasterio": tones("#7a2a6e", "#e06ab0", "#fc8ac8", "#fff0fa", "252,138,200"),
});

/** Resolve a card's nation to a palette key. Unknown nations fall back to Keter Sanctuary. */
export function nationOf(name: string | undefined): Nation {
  return (NATIONS as readonly string[]).includes(name ?? "") ? (name as Nation) : "Keter Sanctuary";
}

export const rgba = (rgb: string, a: number) => `rgba(${rgb},${Math.max(0, Math.min(1, a))})`;
