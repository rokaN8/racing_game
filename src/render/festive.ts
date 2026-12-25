// Christmas dressing for a festive Track (docs/game-spec.md → Christmas dressing): neon firs, fairy lights along the
// edges, falling snow and Santa's sleigh circling overhead. Looks only: physics never sees any of it. Placement is
// pure (tested headlessly); buildFestive draws it.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, LineBasicMaterial, LineSegments, MathUtils, Points, PointsMaterial, Vector3, type Scene } from 'three';
import { sampleAt, type Track } from '../track/bake';
import { boardAt, BOARD, clear, placeTowers } from './scenery';

const FIR_EVERY = 45, FIR_OUT = [14, 26, 38], FIR_H = [16, 24, 20, 30]; // m along the Track; past the edge; heights, in turn
const SNOW = 1500, SNOW_BOX = 140, SNOW_FALL = 5, SNOW_NEAR = 6;        // flakes in a box round the camera; m/s; none nearer
const LIGHT_EVERY = 8, LIGHTS = [0xff4d5e, 0x2bff88, 0xffc93c, 0x5ab4ff];
const SLEIGH_UP = 75, SLEIGH_LAP = 70, SLEIGH_SCALE = 3;                // above the Track's top; s per circle
const GREEN = 0x0d8a43, GOLD = 0xffd75e, WHITE = 0xffffff, RED = 0xff4d5e;

export interface Fir { x: number; z: number; h: number; r: number }
// Firs on the ground either side of the Track in turn. One that would stand in or over any part of the Track, a tower,
// the holo-board or another fir is dropped, as for towers. None at the start line, where it would crowd the camera.
export function placeFirs(T: Track): Fir[] {
  const firs: Fir[] = [], towers = placeTowers(T), board = boardAt(T).p, groundY = T.minY - 2;
  for (let k = 1; k * FIR_EVERY < T.L - FIR_EVERY; k++) {
    const f = sampleAt(T, k * FIR_EVERY), h = FIR_H[k % FIR_H.length], r = h * 0.3;
    const p = f.p.addScaledVector(new Vector3(f.t.z, 0, -f.t.x).normalize(), (k % 2 ? 1 : -1) * (T.halfWidth + FIR_OUT[k % FIR_OUT.length]));
    const apart = (x: number, z: number, d: number) => Math.hypot(p.x - x, p.z - z) > r + d;
    if (clear(T, p.x, p.z, r, groundY + h + 2) && towers.every(t => apart(t.x, t.z, 4)) && firs.every(o => apart(o.x, o.z, o.r + 2))
      && apart(board.x, board.z, BOARD.w / 2)) firs.push({ x: p.x, z: p.z, h, r });
  }
  return firs;
}

// Where flake `base` is on one axis: wrapped into the box round the camera, so the snow never runs out.
export const wrap = (base: number, cam: number) => cam + MathUtils.euclideanModulo(base - cam + SNOW_BOX / 2, SNOW_BOX) - SNOW_BOX / 2;

type Thick = (pts: Vector3[], color: number, px: number) => void;
export function buildFestive(T: Track, scene: Scene, thick: Thick) {
  const groundY = T.minY - 2;
  // Firs: three tiers of six-sided cones, a gold star on top, coloured baubles at the tier corners.
  const needles: Vector3[] = [], stars: Vector3[] = [], bulbs: number[] = [], bulbCol: number[] = [], tint = new Color();
  const bulb = (p: Vector3, k: number) => { bulbs.push(p.x, p.y, p.z); bulbCol.push(...tint.setHex(LIGHTS[k % LIGHTS.length]).toArray()); };
  for (const { x, z, h, r } of placeFirs(T)) {
    const v = (a: number, d: number, y: number) => new Vector3(x + d * Math.cos(a), groundY + y, z + d * Math.sin(a));
    needles.push(v(0, 0, 0), v(0, 0, h * 0.15)); // trunk
    for (let tier = 0; tier < 3; tier++) {
      const foot = h * (0.15 + 0.25 * tier), tip = v(0, 0, Math.min(h, foot + h * 0.42)), rad = r * (1 - 0.27 * tier);
      for (let k = 0; k < 6; k++) {
        const a = v((k * Math.PI) / 3, rad, foot), b = v(((k + 1) * Math.PI) / 3, rad, foot);
        needles.push(a, b, a, tip); bulb(a, k + tier);
      }
    }
    for (let k = 0; k < 3; k++) { // three crossed strokes: a six-pointed star, seen from either side
      const a = (k * Math.PI) / 3, dx = 1.4 * Math.sin(a), dy = 1.4 * Math.cos(a);
      stars.push(new Vector3(x - dx, groundY + h + 1 - dy, z), new Vector3(x + dx, groundY + h + 1 + dy, z));
      stars.push(new Vector3(x, groundY + h + 1 - dy, z - dx), new Vector3(x, groundY + h + 1 + dy, z + dx));
    }
  }
  if (needles.length) { thick(needles, GREEN, 2); thick(stars, GOLD, 3); }

  // Fairy lights: a bulb every 8 m just outside both edges, none over a Gap.
  for (let s = 0, k = 0; s < T.L; s += LIGHT_EVERY, k++) {
    const f = sampleAt(T, s);
    if (!f.gap) for (const side of [-1, 1]) bulb(f.p.clone().addScaledVector(f.r, side * (T.halfWidth + 0.35)).addScaledVector(f.u, 0.35), k);
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; // a disc, or points draw as squares
  const disc = cv.getContext('2d')!; disc.fillStyle = '#fff'; disc.arc(16, 16, 15, 0, 2 * Math.PI); disc.fill();
  const map = new CanvasTexture(cv);
  const points = (pos: Float32Array, size: number, color: number, col?: number[]) => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
    if (col) g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    const m = new Points(g, new PointsMaterial({ size, color, map, alphaTest: 0.5, vertexColors: !!col }));
    scene.add(m); return m;
  };
  points(new Float32Array(bulbs), 0.6, WHITE, bulbCol);

  // Snow: grey, under the bloom threshold, so it stays soft.
  const base = Float32Array.from({ length: SNOW * 3 }, () => Math.random() * SNOW_BOX), snowPos = new Float32Array(SNOW * 3);
  const snow = points(snowPos, 0.3, 0x66707c); snow.frustumCulled = false;

  const sleigh = createSleigh(); scene.add(sleigh);
  const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y: -Infinity };
  for (const p of T.pos) {
    box.x0 = Math.min(box.x0, p.x); box.x1 = Math.max(box.x1, p.x); box.z0 = Math.min(box.z0, p.z); box.z1 = Math.max(box.z1, p.z); box.y = Math.max(box.y, p.y);
  }

  // t: seconds, held still for reduced motion.
  return (t: number, cam: Vector3) => {
    for (let i = 0; i < SNOW; i++) {
      const j = 3 * i, x = wrap(base[j] + 2 * Math.sin(t * 0.5 + i), cam.x), z = wrap(base[j + 2], cam.z);
      let y = wrap(base[j + 1] - t * SNOW_FALL, cam.y);
      if (Math.hypot(x - cam.x, y - cam.y, z - cam.z) < SNOW_NEAR) y = cam.y - SNOW_BOX; // would fill the screen: out of sight
      snowPos[j] = x; snowPos[j + 1] = y; snowPos[j + 2] = z;
    }
    snow.geometry.attributes.position.needsUpdate = true;
    const a = (t / SLEIGH_LAP) * 2 * Math.PI, rx = (box.x1 - box.x0) * 0.35, rz = (box.z1 - box.z0) * 0.35;
    sleigh.position.set((box.x0 + box.x1) / 2 + rx * Math.sin(a), box.y + SLEIGH_UP + 6 * Math.sin(4 * a), (box.z0 + box.z1) / 2 + rz * Math.cos(a));
    sleigh.rotation.y = Math.atan2(rx * Math.cos(a), -rz * Math.sin(a)); // +z along its path
  };
}

// The sleigh and four reindeer in outline, heading +z; the lead one has the red nose. Drawn side-on in (z, y), as two
// flat copies a little apart.
function createSleigh() {
  const g = new Group(), pos: number[] = [], col: number[] = [], c = new Color();
  const path = (hex: number, half: number, ...pts: [z: number, y: number][]) => {
    c.setHex(hex);
    for (const x of half ? [-half, half] : [0]) for (let i = 1; i < pts.length; i++) {
      pos.push(x, pts[i - 1][1], pts[i - 1][0], x, pts[i][1], pts[i][0]); col.push(...c.toArray(), ...c.toArray());
    }
  };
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
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.add(new LineSegments(geo, new LineBasicMaterial({ vertexColors: true })));
  g.scale.setScalar(SLEIGH_SCALE);
  return g;
}
