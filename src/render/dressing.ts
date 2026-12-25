// What a dressed Track's scenery shares (docs/game-spec.md → Christmas, Halloween, Daylight and New Year dressing): spots for props on
// the ground, bulbs along the edges, flakes round the camera, outline figures and their circling flight. Looks only:
// physics never sees any of it. Placement is pure (tested headlessly).
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, LineBasicMaterial, LineSegments, MathUtils, Points, PointsMaterial, Vector3, type Object3D, type Scene } from 'three';
import { sampleAt, type Track } from '../track/bake';
import { boardAt, BOARD, clear, placeTowers } from './scenery';

const PROP_EVERY = 45, PROP_OUT = [14, 26, 38], PROP_H = [16, 24, 20, 30]; // m along the Track; past the edge; heights, in turn
const LIGHT_EVERY = 8;
const BOX = 140, NEAR = 6; // flakes fill a box round the camera, none nearer than NEAR

export type Dressing = 'christmas' | 'halloween' | 'daylight' | 'newyear';
export type Thick = (pts: Vector3[], color: number, px: number, parent?: Object3D) => void;

export interface Prop { x: number; z: number; h: number; r: number }
// Spots on the ground either side of the Track in turn. One that would stand in or over any part of the Track, a tower,
// the holo-board or another prop is dropped, as for towers. None at the start line, where it would crowd the camera.
export function placeProps(T: Track): Prop[] {
  const props: Prop[] = [], towers = placeTowers(T), board = boardAt(T).p, groundY = T.minY - 2;
  for (let k = 1; k * PROP_EVERY < T.L - PROP_EVERY; k++) {
    const f = sampleAt(T, k * PROP_EVERY), h = PROP_H[k % PROP_H.length], r = h * 0.3;
    const p = f.p.addScaledVector(new Vector3(f.t.z, 0, -f.t.x).normalize(), (k % 2 ? 1 : -1) * (T.halfWidth + PROP_OUT[k % PROP_OUT.length]));
    const apart = (x: number, z: number, d: number) => Math.hypot(p.x - x, p.z - z) > r + d;
    if (clear(T, p.x, p.z, r, groundY + h + 2) && towers.every(t => apart(t.x, t.z, 4)) && props.every(o => apart(o.x, o.z, o.r + 2))
      && apart(board.x, board.z, BOARD.w / 2)) props.push({ x: p.x, z: p.z, h, r });
  }
  return props;
}

// Where `base` is on one axis: wrapped into the box round the camera, so whatever fills it never runs out.
export const wrap = (base: number, cam: number, box = BOX) => cam + MathUtils.euclideanModulo(base - cam + box / 2, box) - box / 2;

// The box the Track fills, and its height.
export function extent(T: Track) {
  const xs = T.pos.map(p => p.x), zs = T.pos.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, top: Math.max(...T.pos.map(p => p.y)) };
}

// Round points: `add` one bulb at a time, then `build` them all in one draw call.
export function createBulbs(scene: Scene, colors: number[]) {
  const pos: number[] = [], col: number[] = [], tint = new Color();
  const add = (p: Vector3, k: number) => { pos.push(p.x, p.y, p.z); col.push(...tint.setHex(colors[k % colors.length]).toArray()); };
  return {
    add,
    // A bulb every 8 m just outside both edges, none over a Gap.
    alongEdges(T: Track) {
      for (let s = 0, k = 0; s < T.L; s += LIGHT_EVERY, k++) {
        const f = sampleAt(T, s);
        if (!f.gap) for (const side of [-1, 1]) add(f.p.clone().addScaledVector(f.r, side * (T.halfWidth + 0.35)).addScaledVector(f.u, 0.35), k);
      }
    },
    build: () => { addPoints(scene, new Float32Array(pos), 0.6, 0xffffff, col); },
  };
}

function addPoints(scene: Scene, pos: Float32Array, size: number, color: number, col?: number[]) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; // a disc, or points draw as squares
  const disc = cv.getContext('2d')!; disc.fillStyle = '#fff'; disc.arc(16, 16, 15, 0, 2 * Math.PI); disc.fill();
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  const m = new Points(g, new PointsMaterial({ size, color, map: new CanvasTexture(cv), alphaTest: 0.5, vertexColors: !!col }));
  scene.add(m); return m;
}

// Snow, or anything like it: `count` flakes falling at `fall` m/s (negative: rising).
export function createFlakes(scene: Scene, count: number, size: number, color: number, fall: number) {
  const base = Float32Array.from({ length: count * 3 }, () => Math.random() * BOX), pos = new Float32Array(count * 3);
  const flakes = addPoints(scene, pos, size, color); flakes.frustumCulled = false;
  return (t: number, cam: Vector3) => {
    for (let i = 0; i < count; i++) {
      const j = 3 * i, x = wrap(base[j] + 2 * Math.sin(t * 0.5 + i), cam.x), z = wrap(base[j + 2], cam.z);
      let y = wrap(base[j + 1] - t * fall, cam.y);
      if (Math.hypot(x - cam.x, y - cam.y, z - cam.z) < NEAR) y = cam.y - BOX; // would fill the screen: out of sight
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
    }
    flakes.geometry.attributes.position.needsUpdate = true;
  };
}

// An outline figure drawn side-on in (z, y), heading +z. half: drawn as two flat copies that far either side; 0: one.
export type Path = (hex: number, half: number, ...pts: [z: number, y: number][]) => void;
export function sketch(scale: number, draw: (path: Path) => void) {
  const g = new Group(), pos: number[] = [], col: number[] = [], c = new Color();
  draw((hex, half, ...pts) => {
    c.setHex(hex);
    for (const x of half ? [-half, half] : [0]) for (let i = 1; i < pts.length; i++) {
      pos.push(x, pts[i - 1][1], pts[i - 1][0], x, pts[i][1], pts[i][0]); col.push(...c.toArray(), ...c.toArray());
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.add(new LineSegments(geo, new LineBasicMaterial({ vertexColors: true })));
  g.scale.setScalar(scale);
  return g;
}

// Flies a figure round over the Track, `up` m above its top, once every `secs`.
export function circling(T: Track, g: Group, up: number, secs: number) {
  const e = extent(T), rx = e.w * 0.35, rz = e.d * 0.35;
  return (t: number) => {
    const a = (t / secs) * 2 * Math.PI;
    g.position.set(e.x + rx * Math.sin(a), e.top + up + 6 * Math.sin(4 * a), e.z + rz * Math.cos(a));
    g.rotation.y = Math.atan2(rx * Math.cos(a), -rz * Math.sin(a)); // +z along its path
  };
}
