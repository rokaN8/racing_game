// Whiteout's own Lap checks (shared checks for every Track live in test/track.test.ts), and its Daylight dressing.
import { describe, expect, it } from 'vitest';
import { bakeTrack } from '../../src/track/bake';
import { whiteout } from '../../src/track/tracks/light';
import { newState, type BikeState } from '../../src/bike/physics';
import { TUNING } from '../../src/bike/tuning';
import { createPilot, type Pilot } from '../../src/pilot';
import { placeProps } from '../../src/render/dressing';
import { clear } from '../../src/render/scenery';

const T = bakeTrack(whiteout);
const { gaps, ride } = createPilot(T);
const LINED_UP: Pilot = { airControl: true }; // a player lining up each landing

// Leave a Gap's lip at `speed` (Boosting, so speeds over topSpeed hold) and see how it ends.
const jump = (g: number, speed: number) => {
  const st = newState(T);
  Object.assign(st, { s: gaps[g][0] - 1, speed, boostT: speed > TUNING.topSpeed ? 99 : 0 });
  return ride(st, LINED_UP, s => s.respawns > 0 || (s.mode === 'track' && s.s > gaps[g][1] + 5)).at(-1)!;
};

describe('Whiteout', () => {
  it('has 3 Gaps, a Corkscrew, a Loop, 2 Tunnels, a Boost pad and 6 Checkpoints', () => {
    expect(gaps).toHaveLength(3);
    expect(T.up.filter((u, i) => u.y < -0.9 && (i === 0 || T.up[i - 1].y >= -0.9))).toHaveLength(2); // upside down twice
    expect(T.tunnels).toHaveLength(2);
    expect(T.pads).toHaveLength(1);
    expect(T.cpS).toHaveLength(6);
  });

  it.each([0, 1, 2])('Gap %i respawns at 35 m/s and lands at 45, 55, 65 and 75 m/s', g => {
    expect(jump(g, 35).kind).toBe('respawn');
    for (const v of [45, 55, 65, 75]) {
      const end = jump(g, v);
      expect(end.kind, `${v} m/s: ${end.msg}`).toBe('land');
    }
  });

  it.each([['no Boost', {}], ['Boost at the Gaps', { boost: true }], ['Boost on every straight', { boostStraights: true }]] as const)(
    'a full-throttle Lap with %s is clean, never braking, and leaves every lip at 78 m/s or less', (_, o) => {
      const st = newState(T);
      let was = st.mode, lips = 0;
      const events = ride(st, { ...LINED_UP, ...o }, (s: BikeState) => {
        if (was === 'track' && s.mode === 'air') { lips++; expect(s.vel.length()).toBeLessThanOrEqual(78); }
        was = s.mode;
        return s.laps > 0;
      });
      expect(events.filter(e => e.kind === 'respawn')).toEqual([]);
      expect(lips).toBe(3);
      expect(st.lastLap!).toBeGreaterThan(48);
      expect(st.lastLap!).toBeLessThan(66);
    });
});

describe('Daylight dressing', () => {
  it('stands plenty of props, every one clear of the Track', () => {
    const props = placeProps(T);
    expect(props.length).toBeGreaterThan(30);
    for (const p of props) expect(clear(T, p.x, p.z, p.r, T.minY - 2 + p.h)).toBe(true);
  });
});
