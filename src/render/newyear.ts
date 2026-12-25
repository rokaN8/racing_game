// New Year dressing (docs/game-spec.md → New Year dressing): city blocks with lit windows, a giant clock in the middle
// seconds from midnight, fireworks bursting on the Song's bar, and rain. Looks only.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, EdgesGeometry, Group, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, Points, PointsMaterial, SRGBColorSpace, Vector3, type Scene,
} from 'three';
import type { Track } from '../track/bake';
import { createBulbs, createFlakes, extent, placeProps, type Thick } from './dressing';
import { clear } from './scenery';

const GOLD = 0xffd25a, BLUE = 0x3d8bff, WHITE = 0xe8f0ff;
export const CLOCK_R = 70;                                   // the clock's face
const CLOCK_UP = 110;                                        // its middle, above the ground
const SHELLS = 6, SPARKS = 110, SHELL_LIFE = 2.8, BURST_R = 75; // fireworks: how many at once, points each, s, m
const SHELL_COLORS = [GOLD, BLUE, 0xff4fa0, 0x5dffb0, WHITE];

export function buildNewYear(T: Track, scene: Scene, thick: Thick) {
  const groundY = T.minY - 2;
  buildCity(T, scene, thick, groundY);
  const bulbs = createBulbs(scene, [GOLD, WHITE, BLUE]); bulbs.alongEdges(T); bulbs.build();
  const rain = createFlakes(scene, 900, 0.14, 0x5a6478, 45);
  const e = extent(T), clock = createClock(thick, scene); clock.group.position.set(e.x, groundY + CLOCK_UP, e.z);
  const fireworks = createFireworks(scene, groundY);
  // t: seconds, held at 0 for reduced motion; bar: 0..1 through the Song's bar, null without one
  return (t: number, cam: Vector3, bar: number | null) => {
    rain(t, cam); fireworks(t, cam, bar); clock.set(t);
    clock.group.rotation.y = Math.atan2(cam.x - e.x, cam.z - e.z); // turned to the Bike
  };
}

// Blocks on the prop spots: taller where nothing of the Track passes over them. Three window patterns.
function buildCity(T: Track, scene: Scene, thick: Thick, groundY: number) {
  const box = new BoxGeometry(1.4, 1, 1.4).translate(0, 0.5, 0), edges = new EdgesGeometry(box).attributes.position; // corners 1 m out: inside a prop's r
  const props = placeProps(T), lines: Vector3[] = [], m = new Matrix4();
  for (let v = 0; v < 3; v++) {
    const mine = props.filter((_, k) => k % 3 === v), mesh = new InstancedMesh(box, new MeshBasicMaterial({ map: windows(v), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), mine.length);
    mine.forEach((p, k) => {
      const h = clear(T, p.x, p.z, p.r, Infinity) ? p.h * (1.8 + 0.5 * ((k * 7) % 4)) : p.h;
      m.makeScale(p.r, h, p.r).setPosition(p.x, groundY, p.z); mesh.setMatrixAt(k, m);
      for (let i = 0; i < edges.count; i++) lines.push(new Vector3().fromBufferAttribute(edges, i).applyMatrix4(m));
    });
    scene.add(mesh);
  }
  if (lines.length) thick(lines, 0x24508f, 2);
}

// A dark wall with about half its windows lit, the same every time.
function windows(seed: number) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const g = cv.getContext('2d')!; g.fillStyle = '#04060f'; g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 5; x++) {
    const n = (x * 73 + y * 151 + seed * 37 + x * y * 19) % 11;
    g.fillStyle = n < 3 ? '#b98a35' : n < 5 ? '#5d7fb5' : '#0b1020';
    g.fillRect(5 + x * 11.5, 6 + y * 12.4, 7, 7);
  }
  const tex = new CanvasTexture(cv); tex.colorSpace = SRGBColorSpace; return tex;
}

// The clock: a ring, twelve ticks and hands on a dark face, on two legs. The second hand ticks the last ten seconds to
// midnight, over and over.
function createClock(thick: Thick, scene: Scene) {
  const group = new Group(), R = CLOCK_R, at = (turn: number, r: number, z = 0.5) => new Vector3(r * Math.sin(turn * 2 * Math.PI), r * Math.cos(turn * 2 * Math.PI), z); // turn: 0..1 clockwise from 12
  const face = new Mesh(new CircleGeometry(R, 64), new MeshBasicMaterial({ color: 0x03050c })); group.add(face);
  const ring: Vector3[] = [], ticks: Vector3[] = [], legs: Vector3[] = [];
  for (let k = 0; k < 64; k++) for (const r of [R, R * 0.94]) ring.push(at(k / 64, r), at((k + 1) / 64, r));
  for (let k = 0; k < 12; k++) ticks.push(at(k / 12, R * (k % 3 ? 0.84 : 0.74)), at(k / 12, R * 0.9));
  for (const s of [-1, 1]) legs.push(new Vector3(s * R * 0.5, -R * 0.866, 0), new Vector3(s * R * 0.7, -CLOCK_UP, 0));
  thick(ring, GOLD, 4, group); thick(ticks, WHITE, 5, group); thick(legs, 0x24508f, 4, group);
  thick([at(0, 0), at(-1 / 720, R * 0.5)], GOLD, 8, group); thick([at(0, 0), at(-1 / 90, R * 0.7)], GOLD, 6, group); // hour, minute
  const second = new Group(); thick([at(0.5, R * 0.15, 0.8), at(0, R * 0.82, 0.8)], 0xff4fa0, 3, second); group.add(second);
  scene.add(group);
  return { group, set: (t: number) => { second.rotation.z = ((10 - (Math.floor(t) % 11)) / 60) * 2 * Math.PI; } };
}

// Fireworks: a ring of shells reused in turn, one burst a bar of the Song (every 2 s with no Song to follow) in the sky
// round the camera. One draw call; a burnt-out spark is black, which adds nothing.
function createFireworks(scene: Scene, groundY: number) {
  const n = SHELLS * SPARKS, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const dirs = Array.from({ length: SPARKS }, (_, i) => { // spread evenly over a sphere (the golden angle)
    const y = 1 - (2 * (i + 0.5)) / SPARKS, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return new Vector3(r * Math.cos(a), y, r * Math.sin(a)).multiplyScalar(0.8 + 0.2 * ((i * 0.618) % 1));
  });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('color', new BufferAttribute(col, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; // a disc, or points draw as squares
  const disc = cv.getContext('2d')!; disc.fillStyle = '#fff'; disc.arc(16, 16, 15, 0, 2 * Math.PI); disc.fill();
  const points = new Points(g, new PointsMaterial({ size: 2.6, map: new CanvasTexture(cv), vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  points.frustumCulled = false; scene.add(points);
  const shells = Array.from({ length: SHELLS }, () => ({ at: new Vector3(), t0: -Infinity, tint: new Color() }));
  let next = 0, wasBar = 1, last = -Infinity;
  const burst = (cam: Vector3, t0: number) => {
    const s = shells[next % SHELLS], a = next * 2.39996 + 0.6, d = 260 + 60 * (next % 4);
    s.at.set(cam.x + d * Math.sin(a), groundY + 150 + 35 * (next % 3), cam.z + d * Math.cos(a)); s.t0 = t0;
    s.tint.setHex(SHELL_COLORS[next % SHELL_COLORS.length]); next++;
  };
  return (t: number, cam: Vector3, bar: number | null) => {
    if (t === 0) { if (last !== 0) for (let i = 0; i < SHELLS; i++) burst(cam, -0.9); last = 0; } // reduced motion: hung still, mid-burst
    else if (bar === null ? t - last > 2 : bar < wasBar) { burst(cam, t); last = t; }
    wasBar = bar ?? 1;
    shells.forEach((s, i) => {
      const age = t - s.t0, live = age >= 0 && age < SHELL_LIFE, r = BURST_R * (1 - Math.exp(-2.2 * age)), k = live ? (1 - age / SHELL_LIFE) ** 1.5 : 0;
      dirs.forEach((d, j) => {
        const o = 3 * (i * SPARKS + j);
        if (live) { pos[o] = s.at.x + d.x * r; pos[o + 1] = s.at.y + d.y * r - 5 * age * age; pos[o + 2] = s.at.z + d.z * r; }
        col[o] = s.tint.r * k; col[o + 1] = s.tint.g * k; col[o + 2] = s.tint.b * k;
      });
    });
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  };
}
