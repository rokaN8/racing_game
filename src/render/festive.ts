// Christmas dressing (docs/game-spec.md → Christmas dressing): neon firs, fairy lights along the edges, falling snow and
// Santa's sleigh circling overhead. Looks only.
import { Vector3, type Scene } from 'three';
import type { Track } from '../track/bake';
import { circling, createBulbs, createFlakes, placeProps, sketch, type Thick } from './dressing';

const LIGHTS = [0xff4d5e, 0x2bff88, 0xffc93c, 0x5ab4ff];
const SLEIGH_UP = 75, SLEIGH_LAP = 70, SLEIGH_SCALE = 3; // above the Track's top; s per circle
const GREEN = 0x0d8a43, GOLD = 0xffd75e, WHITE = 0xffffff, RED = 0xff4d5e;

export function buildFestive(T: Track, scene: Scene, thick: Thick) {
  const groundY = T.minY - 2, bulbs = createBulbs(scene, LIGHTS);
  // Firs: three tiers of six-sided cones, a gold star on top, coloured baubles at the tier corners.
  const needles: Vector3[] = [], stars: Vector3[] = [];
  for (const { x, z, h, r } of placeProps(T)) {
    const v = (a: number, d: number, y: number) => new Vector3(x + d * Math.cos(a), groundY + y, z + d * Math.sin(a));
    needles.push(v(0, 0, 0), v(0, 0, h * 0.15)); // trunk
    for (let tier = 0; tier < 3; tier++) {
      const foot = h * (0.15 + 0.25 * tier), tip = v(0, 0, Math.min(h, foot + h * 0.42)), rad = r * (1 - 0.27 * tier);
      for (let k = 0; k < 6; k++) {
        const a = v((k * Math.PI) / 3, rad, foot), b = v(((k + 1) * Math.PI) / 3, rad, foot);
        needles.push(a, b, a, tip); bulbs.add(a, k + tier);
      }
    }
    for (let k = 0; k < 3; k++) { // three crossed strokes: a six-pointed star, seen from either side
      const a = (k * Math.PI) / 3, dx = 1.4 * Math.sin(a), dy = 1.4 * Math.cos(a);
      stars.push(new Vector3(x - dx, groundY + h + 1 - dy, z), new Vector3(x + dx, groundY + h + 1 + dy, z));
      stars.push(new Vector3(x, groundY + h + 1 - dy, z - dx), new Vector3(x, groundY + h + 1 + dy, z + dx));
    }
  }
  if (needles.length) { thick(needles, GREEN, 2); thick(stars, GOLD, 3); }
  bulbs.alongEdges(T); bulbs.build(); // fairy lights

  const snow = createFlakes(scene, 1500, 0.3, 0x66707c, 5); // grey, under the bloom threshold, so it stays soft
  const sleigh = createSleigh(), fly = circling(T, sleigh, SLEIGH_UP, SLEIGH_LAP); scene.add(sleigh);
  return (t: number, cam: Vector3) => { snow(t, cam); fly(t); }; // t: seconds, held still for reduced motion
}

// The sleigh and four reindeer; the lead one has the red nose.
const createSleigh = () => sketch(SLEIGH_SCALE, path => {
  path(RED, 1, [-3, 3], [-2.6, 1], [1.4, 1], [2.4, 2.4], [1.2, 1.9], [-1.4, 1.9], [-3, 3]);    // body
  path(GOLD, 1, [-3, 0], [2, 0], [3, 0.8], [2.6, 1.4]);                                         // runner
  path(WHITE, 0, [-2.4, 2], [-2.8, 3.8], [-1.6, 4], [-1.2, 2]);                                 // the sack
  path(RED, 0, [-0.8, 1.9], [-0.7, 3.4], [0.3, 3.4], [0.5, 1.9]);                               // Santa
  path(WHITE, 0, [-0.6, 3.4], [-0.6, 4.1], [0.2, 4.1], [0.2, 3.4]);                             // his head
  path(RED, 0, [-0.7, 4.1], [-0.9, 5], [0.3, 4.1], [-0.7, 4.1]);                                // his hat
  path(GOLD, 0, [0.4, 2.9], [5, 2.4], [17, 2.4]);                                               // the reins
  for (let k = 0; k < 4; k++) {
    const z = 5 + 3.6 * k;
    path(0xd9a066, 0.5, [z - 0.6, 0], [z, 1.5], [z + 2, 1.5], [z + 2.8, 0.4]);                  // legs and belly
    path(0xd9a066, 0, [z, 1.5], [z, 2.4], [z + 1.9, 2.4], [z + 2.4, 3.4], [z + 3, 3.1], [z + 2.2, 2]); // back, neck, head
    path(0xd9a066, 0.4, [z + 2.3, 3.4], [z + 1.9, 4.3], [z + 2.3, 3.9], [z + 2.5, 4.5]);        // antlers
  }
  path(0xff2020, 0.12, [18.75, 3.2], [19.1, 3.2], [19.1, 2.9], [18.75, 2.9], [18.75, 3.2]);     // the nose
});
