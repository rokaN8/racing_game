// Daylight dressing (docs/game-spec.md → Daylight dressing): solid, brightly painted blocks, pyramids and drums with black
// outlines on the ground, and striped hot-air balloons over the Track. Looks only.
import {
  BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial, LineSegments,
  Matrix4, Mesh, MeshBasicMaterial, SphereGeometry, Vector3, type Scene,
} from 'three';
import type { Track } from '../track/bake';
import { extent, placeProps, type Thick } from './dressing';
import { INK } from './palette';

const PAINT = [0xffd23f, 0xff7a59, 0x4cc9f0, 0x5fe0a8, 0xff8fc7];
const BALLOONS = 9, BALLOON_R = 11, BALLOON_UP = 30, WEDGES = 12; // up: above the Track's top, so none is ever in the way

export function buildDaylight(T: Track, scene: Scene, thick: Thick) {
  const groundY = T.minY - 2, props = placeProps(T), ink: Vector3[] = [], m = new Matrix4(), tint = new Color();
  // Each shape is 1 m tall and stands on y = 0, no corner further than 1 m out: scaled by a prop's r and h it keeps to its spot.
  const shapes = [new BoxGeometry(1.4, 1, 1.4), new ConeGeometry(1, 1, 4), new CylinderGeometry(0.8, 0.8, 1, 12)].map(g => g.translate(0, 0.5, 0));
  shapes.forEach((geo, i) => {
    const mine = props.filter((_, k) => k % shapes.length === i), edges = new EdgesGeometry(geo).attributes.position;
    // polygonOffset: the fill sits just behind its own outline
    const mesh = new InstancedMesh(geo, new MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), mine.length);
    mine.forEach((p, k) => {
      m.makeScale(p.r, p.h, p.r).setPosition(p.x, groundY, p.z);
      mesh.setMatrixAt(k, m); mesh.setColorAt(k, tint.setHex(PAINT[(k + i) % PAINT.length]));
      for (let v = 0; v < edges.count; v++) ink.push(new Vector3().fromBufferAttribute(edges, v).applyMatrix4(m));
    });
    scene.add(mesh);
  });
  if (ink.length) thick(ink, INK, 2);

  const e = extent(T), balloons = Array.from({ length: BALLOONS }, (_, k) => {
    const g = createBalloon(PAINT[k % PAINT.length]), a = k * 2.4, d = 0.25 + 0.4 * ((k * 0.62) % 1); // 2.4 rad: the golden angle, spread out
    g.position.set(e.x + e.w * d * Math.sin(a), 0, e.z + e.d * d * Math.cos(a));
    scene.add(g); return g;
  });
  return (t: number) => balloons.forEach((g, k) => { // t: seconds, held still for reduced motion
    g.position.y = e.top + BALLOON_UP + 14 * (k % 3) + 4 * Math.sin(t * 0.4 + k); g.rotation.y = t * 0.1 + k;
  });
}

// Striped in its paint and white, drawn in to a neck at the bottom, with a basket hanging under it.
function createBalloon(paint: number) {
  const smooth = new SphereGeometry(BALLOON_R, WEDGES, 8), p = smooth.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 1.35);
  const geo = smooth.toNonIndexed(), pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new Color();
  for (let i = 0; i < pos.count; i += 3) { // a face: its middle says which wedge it is in
    const x = pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2), z = pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2);
    c.setHex(Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 1) * WEDGES) % 2 ? paint : 0xffffff);
    for (let k = 0; k < 3; k++) c.toArray(col, 3 * (i + k));
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  const basket = new BoxGeometry(4, 3, 4).translate(0, -BALLOON_R * 1.35 - 5, 0), line = new LineBasicMaterial({ color: INK });
  const g = new Group();
  g.add(new Mesh(geo, new MeshBasicMaterial({ vertexColors: true })), new LineSegments(new EdgesGeometry(geo, 1), line), new Mesh(basket, new MeshBasicMaterial({ color: INK })));
  return g;
}
