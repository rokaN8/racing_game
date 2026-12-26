// Midnight, the New Year Track (docs/game-spec.md → Tracks): a rain-slick city a few seconds from midnight. One big loop
// (360° right in all) round the clock, no crossings and no braking: every turn is a wide R60 sweeper that holds even
// Boosted, but three of the bends are Slick strips, where the Bike answers late.
// Lap: Loop → Slick right → level Gap → lift hill in a Tunnel → drop Gap → Slick S-bend → drop Gap → along the river →
// Slick right → Boost pad → Corkscrew → rolling avenue → home.
import type { Song } from '../../audio/songs';
import { boostPad, buildTrack, corkscrew, gap, kicker, loop, slick, straight, tunnel, turn } from '../turtle';
import type { TrackDef } from '.';

const SPEEDS = { vMin: 40, vMax: 78 }; // slowest that clears every Gap; fastest with Boost (+ a little)
const R = 60, BANK = 28, TOP = 24;     // every turn; the lift hill's height
const right = (deg: number) => turn(deg, R, BANK), left = (deg: number) => turn(-deg, R, -BANK);
const BEND = (90 * Math.PI * R) / 180; // a 90° sweeper's length

const { cps, checkpointCps, gapSegments, boostPads, tunnels, slicks } = buildTrack([
  straight(120), loop(22, 12), straight(80),
  slick(BEND), right(90),                                                 // Slick: the first corner
  straight(70, { checkpoint: true }), kicker(30, 8), gap(0, SPEEDS),      // level Gap
  right(90),
  tunnel(160), straight(160, { rise: TOP }), straight(40),                // lift hill in a Tunnel
  straight(60, { checkpoint: true }), kicker(30, 8), gap(12, SPEEDS),     // drop Gap, deck 12 m lower
  slick(2 * BEND), left(90), right(90),                                   // Slick: the S-bend
  straight(70, { checkpoint: true }), kicker(30, 8), gap(12, SPEEDS),     // drop Gap, back to the ground
  right(90),
  straight(0, { free: 1, checkpoint: true }),                             // along the river
  slick(BEND), right(90),                                                 // Slick: the last corner
  boostPad(80), straight(100, { checkpoint: true }), corkscrew(160),
  straight(80), straight(60, { rise: 8 }), straight(60, { rise: -8 }),    // the avenue's rolling hill
  straight(0, { free: 2, ground: true }), straight(60),
]);

const CHORDS: Record<'F' | 'C' | 'B', Song['bars'][number]> = {
  F: ['F', 41, [53, 57, 60]], C: ['C7', 36, [52, 58, 60]], B: ['B♭', 46, [53, 58, 62]],
};
const LINE = ['c.....A.A...F...', 'G.....F.G...A...', 'F.....D.D...C...'];

export const midnight: TrackDef = {
  id: 'newyear', name: 'Midnight', kind: 'New Year',
  cps, gapSegments, checkpointCps, boostPads, tunnels, slicks, halfWidth: 4, dressing: 'newyear',
  pilot: { airControl: true, boostStraights: true }, pilotTimes: { 1: 45.15, 3: 134.82, 5: 224.54 },
  // Data shards (docs/game-spec.md → Data shards): 6 on the line, 3 off it, 1 hard. Never reorder: found
  // shards are stored by index.
  shards: [
    { s: 60.0, d: 0.0, h: 1.0 },
    { s: 190.0, d: -2.5, h: 1.0 }, // off the line: top of the Loop, near its edge
    { s: 385.0, d: 3.0, h: 1.0 }, // off the line: hugging the inside edge of the first Slick strip
    { s: 700.0, d: -1.5, h: 1.0 },
    { s: 870.0, d: 1.5, h: 1.0 },
    { s: 1158.1, d: 0.0, h: 11.4 }, // hard: the top of the Pilot's flight over the Gap
    { s: 1400.0, d: -1.5, h: 1.0 },
    { s: 1850.0, d: 1.5, h: 1.0 },
    { s: 2550.0, d: 2.5, h: 1.0 }, // off the line: upside down in the Corkscrew
    { s: 2800.0, d: -1.5, h: 1.0 },
  ],
  palette: { primary: 0xffd25a, secondary: 0x3d8bff, sky: 0x02040f }, // champagne gold / electric blue
  // Auld Lang Syne (traditional Scots tune: public domain) in F: the verse, then the chorus, as a music box over a
  // four-on-the-floor.
  song: {
    bpm: 120, echo: 0.3,
    bars: [...'FCFBFCBF' + 'FCFBFCBF'].map(c => CHORDS[c as keyof typeof CHORDS]),
    bass: { pat: 'r.o.r.o.r.o.r.o.', wave: 'sawtooth', cutoff: 420, vol: 0.16, len: 1.6 },
    pad: { wave: 'sawtooth', cutoff: 1100, vol: 0.03, attack: 0.3 },
    arp: { pat: '..0.1.2...0.1.2.', wave: 'square', cutoff: 2400, vol: 0.012, len: 0.8, oct: 12 },
    tune: {
      wave: 'triangle', cutoff: 4000, vol: 0.12, len: 3.5,
      bars: ['F.....F.F...A...', 'G.....F.G...A...', 'F.....F.A...c...', 'd...........d...', ...LINE, 'F...........d...',
        'c.....A.A...F...', 'G.....F.G...d...', 'c.....A.A...c...', 'd...........d...', ...LINE, 'F...........C...'],
    },
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', vol: 0.75 },
  },
};
