// Hobgoblin, the Halloween Track (docs/game-spec.md → Tracks). Seen from above it draws a bedsheet spook: up the left
// side, over the head, down the right side and home along a wavy hem of three points. One big loop (360° right in
// all), no crossings and no braking: every turn is a wide R60 sweeper that holds even Boosted.
// Lap: Loop → level Gap → lift hill in a Tunnel, the crypt → over the head → drop Gap → Boost pad → Corkscrew →
// drop Gap → the hem: grave humps, then a Tunnel through the middle point → humps → home.
import type { Song } from '../../audio/songs';
import { boostPad, buildTrack, corkscrew, gap, kicker, loop, straight, tunnel, turn } from '../turtle';
import type { TrackDef } from '.';

const SPEEDS = { vMin: 40, vMax: 78 }; // slowest that clears every Gap; fastest with Boost (+ a little)
const R = 60, BANK = 28, TOP = 36;     // every turn; the head's height
const right = (deg: number, o = {}) => turn(deg, R, BANK, o), left = (deg: number, o = {}) => turn(-deg, R, -BANK, o);
const HUMP = [straight(60, { rise: 8 }), straight(60, { rise: -8 })]; // a grave hump: a gentle rolling hill

const { cps, checkpointCps, gapSegments, boostPads, tunnels } = buildTrack([
  straight(120), loop(22, 12),                                            // up the left side: Loop
  straight(60, { checkpoint: true }), kicker(30, 8), gap(0, SPEEDS),      // level Gap
  right(45),
  tunnel(220), straight(220, { rise: TOP }), straight(40),                // the crypt: a lift hill in a Tunnel
  right(45),
  straight(60, { checkpoint: true }), kicker(30, 8), gap(12, SPEEDS),     // over the head: drop Gap, deck 12 m lower
  right(45),
  boostPad(80), straight(100), corkscrew(160), straight(40),              // Boost pad into a Corkscrew
  right(45),
  straight(60, { checkpoint: true }), kicker(30, 8), gap(12, SPEEDS),     // down the right side: drop Gap
  straight(0, { free: 1 }),
  right(140, { rise: -12 }),                                              // hem: first point
  ...HUMP,
  left(100),
  straight(120, { checkpoint: true }),
  tunnel((100 * Math.PI * R) / 180), right(100),                          // middle point, in a Tunnel
  ...HUMP,
  left(100),
  straight(0, { free: 2, checkpoint: true }),
  right(140),                                                             // last point
  straight(80, { ground: true }), straight(60),
]);

const CHORDS: Record<'E' | 'D' | 'G' | 'B', Song['bars'][number]> = {
  E: ['Em', 40, [52, 55, 59]], D: ['E drone', 40, [40, 52, 64]], G: ['G', 43, [50, 55, 59]], B: ['B', 35, [51, 54, 59]],
};
const THEME = ['E.4.G.A.B.G.B...', '6.4.6...A.F.A...', 'E.4.G.A.B.G.B.e.', 'd.B.G.B.d.......']; // creeping up from E
const HIGHER = ['B.!.@.e.$.@.$...', 'g.@.g...$.@.$...', 'B.!.@.e.$.@.$...', 'g.@.g...$.......']; // and again from B

export const hobgoblin: TrackDef = {
  id: 'spooky', name: 'Hobgoblin', kind: 'Halloween',
  cps, gapSegments, checkpointCps, boostPads, tunnels, halfWidth: 4, dressing: 'halloween',
  pilot: { airControl: true, boostStraights: true }, pilotTimes: { 1: 47.32, 3: 141.15, 5: 234.97 },
  // Data shards (docs/game-spec.md → Data shards): 6 on the line, 3 off it, 1 hard. Never reorder: found
  // shards are stored by index.
  shards: [
    { s: 60.0, d: 0.0, h: 1.0 },
    { s: 190.0, d: -2.5, h: 1.0 }, // off the line: top of the Loop, near its edge
    { s: 660.0, d: 1.5, h: 1.0 },
    { s: 900.0, d: -1.5, h: 1.0 },
    { s: 1330.0, d: 1.5, h: 1.0 },
    { s: 1407.0, d: 2.5, h: 1.0 }, // off the line: upside down in the Corkscrew
    { s: 1706.0, d: 0.0, h: -0.9 }, // hard: the top of the Pilot's flight over the Gap
    { s: 2230.0, d: 0.0, h: 1.0 },
    { s: 2590.0, d: 3.0, h: 1.0 }, // off the line: hugging the edge in the Tunnel
    { s: 3120.0, d: -1.5, h: 1.0 },
  ],
  palette: { primary: 0xa855ff, secondary: 0xff7a00, sky: 0x07020d }, // witch purple / pumpkin
  // In the Hall of the Mountain King (E. Grieg, 1875: public domain) in E minor: the creeping theme as a music box
  // over a plucked root and fifth, twice from E, twice from B, twice from E again.
  song: {
    bpm: 132, echo: 0.25,
    bars: [...'EDEGEDEG' + 'BBBBBBBB' + 'EDEGEDEE'].map(c => CHORDS[c as keyof typeof CHORDS]),
    bass: { pat: 'r...f...r...f...', wave: 'triangle', cutoff: 900, vol: 0.24, len: 1.5 },
    pad: { wave: 'sawtooth', cutoff: 900, vol: 0.03, attack: 0.6 },
    arp: { pat: '..0...2...0...2.', wave: 'square', cutoff: 2200, vol: 0.012, len: 0.6, oct: 12 },
    tune: {
      wave: 'square', cutoff: 2600, vol: 0.075, len: 2,
      bars: [...THEME, ...THEME, ...HIGHER, ...HIGHER, ...THEME, ...THEME.slice(0, 3), 'd.B.G.B.E.......'],
    },
    drums: { kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.', vol: 0.75 },
  },
};
