// Halloween dressing (docs/game-spec.md → Halloween dressing): jack-o'-lanterns, bare trees and gravestones with a spook
// over each, a giant jack-o'-lantern in the middle that turns to watch the Bike, bats, will-o'-wisps and a witch
// circling overhead. Looks only.
import { BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, SphereGeometry, Vector3, type Scene } from 'three';
import type { Track } from '../track/bake';
import { circling, createBulbs, createFlakes, extent, placeProps, sketch, wrap, type Thick } from './dressing';

const LIGHTS = [0xff7a00, 0xa855ff, 0x5dff4a];
const RIND = 0x9c4200, GLOW = 0xffc23a, STEM = 0x2f8f3a, BARK = 0x6b4a8c, STONE = 0x6f7690, SPOOK = 0xd8e4ff;
export const GIANT_R = 60;                              // the giant jack-o'-lantern
const WITCH_UP = 60, WITCH_LAP = 55, WITCH_SCALE = 5;   // above the Track's top; s per circle
const BATS = 36, BAT_BOX = 420, BAT_UP = [30, 60];      // a box round the camera; m above the ground, and how much more

export function buildSpooky(T: Track, scene: Scene, thick: Thick) {
  const groundY = T.minY - 2, bark: Vector3[] = [], stone: Vector3[] = [], spooks: Group[] = [];
  placeProps(T).forEach(({ x, z, h, r }, i) => {
    const near = T.pos.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
    const yaw = Math.atan2(near.x - x, near.z - z); // facing the Track
    if (i % 3 === 0) { const j = jackOLantern(scene, thick, r, 2); j.position.set(x, groundY, z); j.rotation.y = yaw; }
    else if (i % 3 === 1) branch(bark, new Vector3(x, groundY, z), new Vector3(0, 1, 0), h * 0.4, 4, i);
    else {
      gravestone(stone, new Vector3(x, groundY, z), yaw, r);
      const s = createSpook(); s.position.set(x, groundY + r * 2.4, z); scene.add(s); spooks.push(s);
    }
  });
  if (bark.length) thick(bark, BARK, 2);
  if (stone.length) thick(stone, STONE, 3);
  const bulbs = createBulbs(scene, LIGHTS); bulbs.alongEdges(T); bulbs.build();

  const e = extent(T), giant = jackOLantern(scene, thick, GIANT_R, 4); giant.position.set(e.x, groundY, e.z);
  const wisps = createFlakes(scene, 400, 0.35, 0x2f8f3a, -2);
  const witch = createWitch(), fly = circling(T, witch, WITCH_UP, WITCH_LAP); scene.add(witch);
  const bats = createBats(scene, groundY);
  return (t: number, cam: Vector3) => { // t: seconds, held still for reduced motion
    wisps(t, cam); fly(t); bats(t, cam);
    giant.rotation.y = Math.atan2(cam.x - e.x, cam.z - e.z);
    spooks.forEach((s, i) => { // bob over the grave, facing the camera (drawn in its z-y plane)
      s.children[0].position.y = 0.5 * Math.sin(1.5 * t + i); s.rotation.y = Math.atan2(cam.x - s.position.x, cam.z - s.position.z) + Math.PI / 2;
    });
  };
}

// A squat ribbed pumpkin `r` in radius sitting on the ground, face to +z, dark inside so its far side is hidden.
function jackOLantern(scene: Scene, thick: Thick, r: number, px: number) {
  const g = new Group(), SQUAT = 0.8;
  // a point on the rind: a round from the face, e up from the middle, both in radians
  const at = (a: number, e: number, k = 1.01) => new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e) * SQUAT + SQUAT, Math.cos(a) * Math.cos(e)).multiplyScalar(r * k);
  const ribs: Vector3[] = [], face: Vector3[] = [];
  for (let k = 0; k < 12; k++) for (let j = 0; j < 12; j++) {
    const a = ((k + 0.5) * Math.PI) / 6, e = (n: number) => -Math.PI / 2 + (n * Math.PI) / 12;
    ribs.push(at(a, e(j)), at(a, e(j + 1)));
  }
  const draw = (...pts: [a: number, e: number][]) => { for (let i = 0; i < pts.length; i++) face.push(at(...pts[i], 1.03), at(...pts[(i + 1) % pts.length], 1.03)); };
  for (const s of [-1, 1]) draw([0.2 * s, 0.18], [0.62 * s, 0.24], [0.45 * s, 0.6]); // eyes
  draw([-0.1, 0], [0.1, 0], [0, 0.17]);                                             // nose
  draw([-0.75, -0.08], [-0.45, -0.22], [-0.3, -0.12], [-0.15, -0.28], [0, -0.16], [0.15, -0.28], [0.3, -0.12], [0.45, -0.22], [0.75, -0.08], // grin
    [0.5, -0.45], [0.32, -0.36], [0.16, -0.54], [0, -0.42], [-0.16, -0.54], [-0.32, -0.36], [-0.5, -0.45]);
  const top = 2 * SQUAT * r;
  thick(ribs, RIND, px, g); thick(face, GLOW, px * 1.5, g);
  thick([new Vector3(0, top, 0), new Vector3(0.05 * r, top + 0.2 * r, 0), new Vector3(0.05 * r, top + 0.2 * r, 0), new Vector3(0.2 * r, top + 0.3 * r, 0)], STEM, px * 2, g);
  const inside = new Mesh(new SphereGeometry(r * 0.96, 24, 16), new MeshBasicMaterial({ color: 0x120600 }));
  inside.scale.y = SQUAT; inside.position.y = SQUAT * r; g.add(inside);
  scene.add(g);
  return g;
}

// A bare tree: each branch forks in three, crooked but the same every time (seeded by its place in the list).
function branch(out: Vector3[], from: Vector3, dir: Vector3, len: number, forks: number, seed: number) {
  const to = from.clone().addScaledVector(dir, len);
  out.push(from, to);
  if (forks > 1) for (let k = 0; k < 3; k++) {
    const a = seed * 1.7 + (k * 2 * Math.PI) / 3, tilt = new Vector3(Math.cos(a), 0.25, Math.sin(a));
    branch(out, to, dir.clone().addScaledVector(tilt, 0.8).normalize(), len * 0.55, forks - 1, seed + k + 1);
  }
}

// A round-topped gravestone with a cross on it, its face turned to `yaw`.
function gravestone(out: Vector3[], p: Vector3, yaw: number, r: number) {
  const w = r * 0.5, at = (x: number, y: number, z: number) => new Vector3(p.x + x * Math.cos(yaw) + z * Math.sin(yaw), p.y + y, p.z - x * Math.sin(yaw) + z * Math.cos(yaw));
  const rim: [number, number][] = [[-w, 0], ...Array.from({ length: 9 }, (_, k): [number, number] => [-w * Math.cos((k * Math.PI) / 8), r + w * Math.sin((k * Math.PI) / 8)]), [w, 0]];
  for (const z of [-0.8, 0.8]) for (let i = 1; i < rim.length; i++) out.push(at(...rim[i - 1], z), at(...rim[i], z));
  for (const [x, y] of rim) out.push(at(x, y, -0.8), at(x, y, 0.8));
  out.push(at(0, r * 0.4, 0.85), at(0, r * 1.2, 0.85), at(-w * 0.5, r * 0.95, 0.85), at(w * 0.5, r * 0.95, 0.85));
}

// A bedsheet spook, as the Track's own outline: a round head, a wavy hem, two eyes and a surprised mouth.
const createSpook = () => sketch(1.6, path => {
  const head = Array.from({ length: 9 }, (_, k): [number, number] => [-1.5 * Math.cos((k * Math.PI) / 8), 3 + 1.5 * Math.sin((k * Math.PI) / 8)]);
  path(SPOOK, 0, ...head, [1.6, 0], [1, 0.6], [0.5, 0], [0, 0.6], [-0.5, 0], [-1, 0.6], [-1.6, 0], head[0]);
  for (const s of [-0.5, 0.5]) path(SPOOK, 0, [s, 3.6], [s + 0.2, 3.2], [s, 2.8], [s - 0.2, 3.2], [s, 3.6]);
  path(SPOOK, 0, [0, 2.4], [0.25, 2.1], [0, 1.8], [-0.25, 2.1], [0, 2.4]);
});

// The witch on her broom, her cat behind her.
const createWitch = () => sketch(WITCH_SCALE, path => {
  path(0xc98a4b, 0.1, [-3, 0.9], [4, 1.3]);                                                   // broomstick
  for (const y of [0.2, 0.6, 1, 1.4]) path(GLOW, 0, [-3, 0.9], [-5, y]);                       // bristles
  path(0xa855ff, 0.3, [-0.8, 1.1], [0.4, 3.2], [1, 2.9], [1.1, 1.2], [1.4, 0], [1.9, 0]);      // robe and boot
  path(0xa855ff, 0, [0.4, 3.2], [-1.4, 2.7], [-2.4, 2.9], [-1.2, 2], [-0.4, 1.8]);             // cape, streaming
  path(0xa855ff, 0, [0.9, 2.7], [2.2, 1.25]);                                                  // arm
  path(0x5dff4a, 0, [0.4, 3.2], [0.4, 4.1], [1.2, 4.1], [1.2, 3.8], [1.7, 3.6], [1.2, 3.5], [1, 3.1], [0.4, 3.2]); // face, long nose
  path(0xff7a00, 0.2, [-0.2, 4.1], [1.9, 4.1], [1.2, 4.2], [0.3, 6], [-0.5, 5.8], [0.3, 5.4], [0.3, 4.2], [-0.2, 4.1]); // bent hat
  path(GLOW, 0, [-1.4, 1], [-1.5, 1.8], [-1.7, 2.3], [-1.4, 2.1], [-1.2, 2.3], [-1.1, 1.8], [-1.1, 1]);  // cat
});

// Bats: two flapping wings each, crossing a box round the camera so there are always some about. One draw call.
function createBats(scene: Scene, groundY: number) {
  const SEGS = 6, pos = new Float32Array(BATS * SEGS * 6), rnd = Array.from({ length: BATS }, () => [0, 0, 0, 0].map(() => Math.random()));
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
  const m = new LineSegments(g, new LineBasicMaterial({ color: 0xb583ff })); m.frustumCulled = false; scene.add(m);
  return (t: number, cam: Vector3) => {
    let k = 0;
    rnd.forEach(([a, b, c, d], i) => {
      const yaw = d * 2 * Math.PI, sn = Math.sin(yaw), cs = Math.cos(yaw), v = 10 + 8 * c;
      const x = wrap(a * BAT_BOX + v * t * sn, cam.x, BAT_BOX), z = wrap(b * BAT_BOX + v * t * cs, cam.z, BAT_BOX);
      const y = groundY + BAT_UP[0] + BAT_UP[1] * c + 3 * Math.sin(t + i), flap = Math.sin(9 * t + i);
      const put = (out: number, up: number, fwd: number) => { pos[k++] = x + out * cs + fwd * sn; pos[k++] = y + up; pos[k++] = z - out * sn + fwd * cs; };
      for (const s of [-1, 1]) { // shoulder → wrist → tip → back to the body
        put(0, 0, 0.8); put(1.6 * s, 0.9 * flap, 0.9); put(1.6 * s, 0.9 * flap, 0.9); put(3.4 * s, 0.4 * flap, -0.4); put(3.4 * s, 0.4 * flap, -0.4); put(0, 0, -0.6);
      }
    });
    g.attributes.position.needsUpdate = true;
  };
}
