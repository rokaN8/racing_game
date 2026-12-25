// Sleighride, the Christmas Track (docs/game-spec.md → Tracks). Seen from above it draws a Christmas tree: up the left
// side of the trunk, out and in along two tiers of branches, over the top and back down the right side. One big loop
// (360° right in all), no crossings and no braking: every turn is a wide R60 sweeper that holds even Boosted.
// Lap: trunk → Boost pad along the bottom branch → Loop → level Gap → snowdrift → lift hill in a Tunnel → the treetop → drop Gap →
// snowdrift → level Gap → Double Loop back along the bottom branch → down the trunk → U-turn in a Tunnel, the chimney.
import type { Song } from '../../audio/songs';
import { boostPad, buildTrack, gap, kicker, loop, straight, tunnel, turn } from '../turtle';
import type { TrackDef } from '.';

const SPEEDS = { vMin: 40, vMax: 76 }; // slowest that clears every Gap; fastest with Boost (+ a little)
const R = 60, BANK = 28, TOP = 36;     // every turn; the treetop's height
const right = (deg: number, o = {}) => turn(deg, R, BANK, o), left = (deg: number, o = {}) => turn(-deg, R, -BANK, o);

const { cps, checkpointCps, gapSegments, boostPads, tunnels } = buildTrack([
  straight(110),                                                          // up the trunk
  left(90),
  boostPad(90), straight(150),                                            // bottom branch, out to the left
  right(140),                                                             // branch tip
  straight(80, { checkpoint: true }), loop(22, 12),                        // Loop, up the lower tier
  straight(40), kicker(30, 8), gap(0, SPEEDS),                            // level Gap, over to the branch
  left(130),
  straight(60, { rise: 8 }), straight(60, { rise: -8 }),                  // snowdrift, out along the upper tier
  right(130),                                                             // branch tip
  straight(60, { checkpoint: true }),
  tunnel(230), straight(230, { rise: TOP }), straight(60),                // lift hill, in a Tunnel
  right(80),                                                              // over the treetop
  straight(70, { checkpoint: true }), kicker(30, 8), gap(12, SPEEDS),     // drop Gap: deck 12 m lower
  right(130, { rise: -8 }),                                               // branch tip
  straight(60, { rise: 6 }), straight(60, { rise: -6 }),                  // snowdrift, back in to the trunk
  left(130, { rise: -6 }),
  straight(70, { checkpoint: true }), kicker(30, 8), gap(0, SPEEDS),      // level Gap, down the lower tier
  right(140),                                                             // branch tip
  straight(70, { checkpoint: true, ground: true }), loop(22, 12), loop(22, 12), // Double Loop
  straight(0, { free: 1 }),                                               // bottom branch, back to the trunk
  left(90),
  straight(0, { free: 2 }),                                               // down the trunk
  tunnel(Math.PI * R), right(180),                                        // the chimney: a U-turn in a Tunnel
]);

const CHORDS: Record<'C' | 'F' | 'G' | 'D', Song['bars'][number]> = {
  C: ['C', 36, [60, 64, 67]], F: ['F', 41, [53, 57, 60]], G: ['G', 43, [55, 59, 62]], D: ['D7', 38, [50, 54, 57, 60]],
};

export const sleighride: TrackDef = {
  id: 'festive', name: 'Sleighride', kind: 'Christmas',
  cps, gapSegments, checkpointCps, boostPads, tunnels, halfWidth: 4, dressing: 'christmas',
  pilot: { airControl: true, boostStraights: true }, pilotTimes: { 1: 59.82, 3: 177.93, 5: 296.03 },
  // Data shards (docs/game-spec.md → Data shards): 6 on the line, 3 off it, 1 hard. Never reorder: found
  // shards are stored by index.
  shards: [
    { s: 230.0, d: 0.0, h: 1.0 },
    { s: 650.0, d: 2.5, h: 1.0 }, // off the line: top of a Loop, near its edge
    { s: 1060.0, d: 1.5, h: 1.0 },
    { s: 1300.0, d: 3.0, h: 1.0 }, // off the line: hugging the edge
    { s: 1500.0, d: -1.5, h: 1.0 },
    { s: 1911.2, d: 0.0, h: -2.6 }, // hard: the top of the Pilot's flight over the Gap
    { s: 2360.0, d: 0.0, h: 1.0 },
    { s: 2820.0, d: -1.5, h: 1.0 },
    { s: 3161.0, d: -2.5, h: 1.0 }, // off the line: top of a Loop, near its edge
    { s: 3680.0, d: 1.5, h: 1.0 },
  ],
  palette: { primary: 0x9fe8ff, secondary: 0xff4d5e, sky: 0x020714 }, // ice / holly berry
  // Jingle Bells (J. L. Pierpont, 1857: public domain), verse then chorus in C major: a music-box tune with an echo
  // over warm pads, a soft half-time beat and sleigh bells on every eighth.
  song: {
    bpm: 108, echo: 0.3,
    bars: [...'CCCFFGGCCCCFFGGC' + 'CCCCFCDGCCCCFCGC'].map(c => CHORDS[c as keyof typeof CHORDS]),
    bass: { pat: 'r.....r.f.......', wave: 'triangle', cutoff: 700, vol: 0.2, len: 4 },
    pad: { wave: 'sawtooth', cutoff: 1500, vol: 0.035, attack: 0.5 },
    arp: { pat: '..0...1...2...1.', wave: 'triangle', cutoff: 5000, vol: 0.02, len: 1.5, oct: 24 },
    tune: {
      wave: 'triangle', cutoff: 6000, vol: 0.11, len: 6,
      bars: [
        'G...e...d...c...', 'G...........G.G.', 'G...e...d...c...', 'A...............', // dashing through the snow
        'A...f...e...d...', 'B...............', 'g...g...f...d...', 'e...............',
        'G...e...d...c...', 'G...........G...', 'G...e...d...c...', 'A...........A...',
        'A...f...e...d...', 'g...g...g...g...', 'a...g...f...d...', 'c.......g.......',
        'e...e...e.......', 'e...e...e.......', 'e...g...c.....d.', 'e...............', // jingle bells
        'f...f...f.....f.', 'f...e...e...e.e.', 'e...d...d...e...', 'd.......g.......',
        'e...e...e.......', 'e...e...e.......', 'e...g...c.....d.', 'e...............',
        'f...f...f.....f.', 'f...e...e...e.e.', 'g...g...f...d...', 'c...............',
      ],
    },
    drums: { kick: 'x.........x.....', snare: '........x.......', hat: 'x.x.x.x.x.x.x.x.', vol: 0.75 },
  },
};
