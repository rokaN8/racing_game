// Slick strips (docs/game-spec.md → Design rules → Slick strips): turtle placement, bake, and how the Bike handles there.
import { describe, expect, it } from 'vitest';
import { bakeTrack } from '../src/track/bake';
import { buildTrack, slick, straight, turn } from '../src/track/turtle';
import { gripAt, newState, step, type BikeState } from '../src/bike/physics';
import { HARDEST, TUNING, type Tuning } from '../src/bike/tuning';
import { createPilot, DT, NONE } from '../src/pilot';

const BEND = (90 * Math.PI * 60) / 180;
// a rectangle of R60 banked turns, the first one a Slick strip
const { cps, checkpointCps, slicks } = buildTrack([
  straight(150), slick(BEND), turn(90, 60, 28), straight(0, { free: 1 }), turn(90, 60, 28),
  straight(0, { free: 2 }), turn(90, 60, 28), straight(300), turn(90, 60, 28),
]);
const def = { cps, checkpointCps, gapSegments: [], halfWidth: 4, slicks };
const T = bakeTrack(def), dry = bakeTrack({ ...def, slicks: [] });

// Through the bend at `speed`, steered by `steer`; returns the widest it got off the centre line.
function bend(on: typeof T, steer: (st: BikeState) => number, speed = 55) {
  const st = newState(on); Object.assign(st, { s: 140, speed });
  let wide = 0;
  while (st.s < 150 + BEND && st.mode === 'track') { step(st, { ...NONE, throttle: 1, steer: steer(st) }, TUNING, on, DT); wide = Math.max(wide, Math.abs(st.d)); }
  return { wide, st };
}

describe('Slick strips', () => {
  it('start where the piece after them starts and change the handling only there', () => {
    expect(T.slicks).toHaveLength(1);
    expect(T.slicks[0].s).toBeCloseTo(150, -1);
    const { s, len } = T.slicks[0];
    for (const off of [s - 1, s + len + 1]) expect(gripAt(T, off, TUNING)).toBe(TUNING);
    expect(gripAt(T, s + 1, TUNING).steerResponse).toBeLessThan(TUNING.steerResponse);
    expect(gripAt(T, s + 1 + T.L, TUNING)).toEqual(gripAt(T, s + 1, TUNING)); // round the Lap
  });

  it('full steer holds the same turns as off one, at every difficulty', () => {
    for (const P of [TUNING, { ...TUNING, ...HARDEST } as Tuning]) {
      const g = gripAt(T, T.slicks[0].s + 1, P);
      expect(g.steerRate * g.steerResponse).toBeCloseTo(P.steerRate * P.steerResponse);
    }
    for (const v of [55, 75]) expect(bend(T, () => 1, v).st.d).toBeGreaterThan(0); // pulled left, steered right: ends inside
  });

  it('a rider steering on or off, 0.1 s late, drifts at least twice as wide as on dry Track but stays on; the Pilot holds the line', () => {
    const late = () => { const seen: number[] = []; return (st: BikeState) => { seen.push(st.d); const d = seen[Math.max(0, seen.length - 13)]; return d < -0.5 ? 1 : d > 0.5 ? -1 : 0; }; };
    const wet = bend(T, late());
    expect(wet.wide).toBeGreaterThan(2 * bend(dry, late()).wide);
    expect(wet.st.mode).toBe('track');
    const { steerToCentre } = createPilot(T);
    expect(bend(T, steerToCentre).wide).toBeLessThan(1);
  });
});
