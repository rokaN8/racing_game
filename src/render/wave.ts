// The Derezz wave's wall of light (docs/game-spec.md → Derezz wave): a grid of light across the Track with fainter sheets
// trailing behind it, placed in the Track's frame, so it follows round Loops. One, moved to whichever Track is ridden.
import { AdditiveBlending, CanvasTexture, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, NormalBlending, PlaneGeometry, SRGBColorSpace, type Scene } from 'three';
import { sampleAt, type Track } from '../track/bake';

export const WAVE_COLOR = '#ff2255';
const H = 11, OVER = 3, SHEETS = 4, GAP = 5; // m: height, past each edge, sheets, between them

export function createWaveWall() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d')!, fade = g.createLinearGradient(0, 256, 0, 0); // solid at the deck, gone at the top
  fade.addColorStop(0, `${WAVE_COLOR}b0`); fade.addColorStop(1, `${WAVE_COLOR}18`);
  g.fillStyle = fade; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = WAVE_COLOR; g.lineWidth = 4; g.strokeRect(2, 2, 252, 252); g.lineWidth = 2;
  for (let k = 32; k < 256; k += 32) { g.moveTo(k, 0); g.lineTo(k, 256); g.moveTo(0, k); g.lineTo(256, k); }
  g.stroke();
  const map = new CanvasTexture(cv); map.colorSpace = SRGBColorSpace;
  const group = new Group(), basis = new Matrix4(), sheets = Array.from({ length: SHEETS }, (_, k) => {
    const m = new Mesh(new PlaneGeometry(1, H).translate(0, H / 2, 0), new MeshBasicMaterial({ map, transparent: true, opacity: 0.9 / (k + 1), depthWrite: false, side: DoubleSide }));
    group.add(m); return m;
  });
  // at: how far round the wave is, in m; null hides it
  return (scene: Scene, T: Track, at: number | null) => {
    group.visible = at !== null;
    if (at === null) return;
    if (group.parent !== scene) { // light added to a bright world shows nothing there
      scene.add(group);
      for (const s of sheets) { s.material.blending = scene.userData.light ? NormalBlending : AdditiveBlending; s.material.needsUpdate = true; }
    }
    sheets.forEach((s, k) => {
      const f = sampleAt(T, at - k * GAP);
      s.position.copy(f.p); s.scale.x = 2 * (T.halfWidth + OVER);
      s.quaternion.setFromRotationMatrix(basis.makeBasis(f.r, f.u, f.t.negate()));
    });
  };
}
