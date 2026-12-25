// Whiteout, the light-theme Track (docs/game-spec.md → Tracks, Daylight dressing): a black Track through a bright world,
// every other Track's look turned inside out. It runs anticlockwise (720° left in all, 360° of it a Helix) with no
// braking: every turn is a wide R60 sweeper that holds even Boosted.
// Lap: Boost pad → long Corkscrew → left → level Gap → Rollercoaster → left → lift hill in a Tunnel → drop Gap →
// Helix down to the ground → Loop → level Gap → left → home in a Tunnel.
import type { Song } from '../../audio/songs';
import { boostPad, buildTrack, corkscrew, gap, kicker, loop, straight, tunnel, turn } from '../turtle';
import type { TrackDef } from '.';

const SPEEDS = { vMin: 40, vMax: 78 }; // slowest that clears every Gap; fastest with Boost (+ a little)
const R = 60, BANK = 28, TOP = 36;     // every turn; the lift hill's height
const left = (deg: number, o = {}) => turn(-deg, R, -BANK, o);

const { cps, checkpointCps, gapSegments, boostPads, tunnels } = buildTrack([
  straight(120),
  boostPad(80), straight(100), corkscrew(240, { dir: -1, hold: 80 }), straight(60), // Boost pad into the long Corkscrew
  left(90),
  straight(60, { checkpoint: true }), kicker(30, 8), gap(0, SPEEDS),      // level Gap
  straight(70, { rise: 10 }), straight(70, { rise: -10 }),                // Rollercoaster: two rolling hills
  straight(60, { rise: 8 }), straight(60, { rise: -8 }),
  straight(0, { free: 1 }),
  left(90),
  straight(40, { checkpoint: true }),
  tunnel(220), straight(220, { rise: TOP }), straight(60),                // lift hill, in a Tunnel
  straight(60, { checkpoint: true }), kicker(30, 8), gap(12, SPEEDS),     // drop Gap, deck 12 m lower
  straight(60),
  left(450, { rise: -24 }),                                               // Helix down
  straight(60, { checkpoint: true, ground: true }), straight(60), loop(22, 12),        // Loop
  straight(100),
  straight(60, { checkpoint: true }), kicker(30, 8), gap(0, SPEEDS),      // level Gap
  straight(80),
  left(90),
  tunnel(120), straight(0, { free: 2, ground: true }),                                  // home, in a Tunnel
]);
const INTRO = ['d..B..A...B.d...', '!..A..E.....A...', 'd..B..4...A.B...', 'A..4..!.....A...', 'B..d..e...d.B...', '!..e..A.....!...', 'd..A..4...A.d...', '$.....e...d.....'];
const LIFT = ['$...d...B...d...', 'e...!...A...!...', '$...d..$..a.$...', 'e...!.......A...', 'g..$..d...B.d...', 'e..!..A...!.e...', '$..e..d...A.4...', 'D..4..A...d.....'];
const CHORDS: Song['bars'] = [
  ['Gmaj7', 43, [55, 59, 62, 66]], ['A', 45, [57, 61, 64, 69]], ['Bm7', 35, [54, 57, 59, 62]], ['F#m7', 42, [52, 57, 61, 64]],
  ['Gmaj7', 43, [55, 59, 62, 66]], ['A', 45, [57, 61, 64, 69]], ['D', 38, [54, 57, 62, 66]], ['D', 38, [54, 57, 62, 66]],
];

export const whiteout: TrackDef = {
  id: 'light', name: 'Whiteout', kind: 'Light mode',
  cps, gapSegments, checkpointCps, boostPads, tunnels, halfWidth: 4, dressing: 'daylight',
  pilot: { airControl: true, boostStraights: true }, pilotTimes: { 1: 53.04, 3: 159.68, 5: 266.31 },
  // Data shards (docs/game-spec.md → Data shards): 6 on the line, 3 off it, 1 hard. Never reorder: found
  // shards are stored by index.
  shards: [
    { s: 90.0, d: 0.0, h: 1.0 },
    { s: 340.0, d: 2.5, h: 1.0 }, // off the line: upside down in the Corkscrew
    { s: 767.0, d: 0.0, h: 4.6 }, // hard: the top of the Pilot's flight over the first Gap
    { s: 960.0, d: -1.5, h: 1.0 },
    { s: 1180.0, d: 1.5, h: 1.0 },
    { s: 1420.0, d: 3.0, h: 1.0 }, // off the line: hugging the edge in the Tunnel
    { s: 1920.0, d: 0.0, h: 1.0 },
    { s: 2200.0, d: -3.0, h: 1.0 }, // off the line: inside edge of the Helix
    { s: 2620.0, d: 0.0, h: 1.0 },
    { s: 3100.0, d: 1.5, h: 1.0 },
  ],
  palette: { primary: 0x0091ff, secondary: 0xff4a10, sky: 0xf4f9ff, light: true }, // azure / vermilion on white
  // Sunny filter house, D major: four-on-the-floor, an off-beat bass, and an original syncopated music-box melody that
  // lifts an octave for its second half.
  song: {
    bpm: 124, echo: 0.3,
    bars: [...CHORDS, ...CHORDS],
    bass: { pat: '..r...r...r.f.o.', wave: 'sawtooth', cutoff: 750, vol: 0.15, len: 1.6 },
    pad: { wave: 'sawtooth', cutoff: 2200, vol: 0.035, attack: 0.25 },
    arp: { pat: '0..2..1...3.2...', wave: 'square', cutoff: 2600, vol: 0.016, len: 0.9, oct: 12 },
    tune: { bars: [...INTRO, ...LIFT], wave: 'triangle', cutoff: 5000, vol: 0.09, len: 2.5 },
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx', vol: 0.85 },
  },
};
