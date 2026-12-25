// A Track's neon palette (docs/game-spec.md → Palettes): three authored colours, the darks derived from them.
import { Color } from 'three';

export interface Palette {
  primary: number;   // Track edges; first Menu colour (swatch, band, outline)
  secondary: number; // Checkpoint lines, FINISH arch and text; second Menu colour
  sky: number;       // solid background: very dark, or near white with `light`
  light?: boolean;   // the light theme: a black Track through a bright world (docs/game-spec.md → Light theme)
}

// Mixed byte-wise in sRGB, as the hex is authored: mixing in linear space makes the darks far brighter, and they bloom.
const mix = (a: number, b: number, k: number) =>
  [16, 8, 0].reduce((out, sh) => {
    const ca = (a >> sh) & 255, cb = (b >> sh) & 255;
    return out | (Math.round(ca + (cb - ca) * k) << sh);
  }, 0);

export const INK = 0x0b0d12; // the light theme's black

// Every colour a Track's scene uses. The darks stay below the bloom threshold, so only the neon glows.
export function derive(p: Palette) {
  if (p.light) return { // deck near-black as ever, but the world is mixed from a bright sky instead of from black
    light: true, edge: p.primary, accent: p.secondary, sky: p.sky,
    fill: INK, rungs: mix(INK, p.primary, 0.35), tunnel: mix(p.sky, p.primary, 0.7),
    gridMajor: mix(p.sky, p.primary, 0.6), gridMinor: mix(p.sky, p.primary, 0.4),
    sunTop: mix(p.sky, p.secondary, 0.5), sunBottom: p.secondary,
    mountain: mix(p.sky, p.primary, 0.6), mountainFill: mix(p.sky, p.primary, 0.2), star: p.sky,
  };
  return {
    light: false, edge: p.primary, accent: p.secondary, sky: p.sky,
    fill: mix(p.sky, p.primary, 0.06), rungs: mix(0, p.primary, 0.3), tunnel: mix(0, p.primary, 0.6), // Tunnel strands: a softer glow than the edges
    gridMajor: mix(0, p.primary, 0.22), gridMinor: mix(0, p.primary, 0.1),
    // the horizon: a dimmed sun that only blooms a little, mountains and stars below the threshold
    sunTop: mix(p.sky, p.secondary, 0.6), sunBottom: mix(p.sky, p.primary, 0.6),
    mountain: mix(0, p.primary, 0.35), mountainFill: mix(p.sky, p.primary, 0.03), star: mix(p.sky, 0xffffff, 0.4),
  };
}

export const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
export const color = (hex: number) => new Color(hex);
