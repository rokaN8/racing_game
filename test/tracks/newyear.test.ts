// Midnight's own Lap checks (shared checks for every Track live in test/track.test.ts), and its New Year dressing.
import { describe, expect, it } from 'vitest';
import { bakeTrack } from '../../src/track/bake';
import { midnight } from '../../src/track/tracks/newyear';
import { newState, type BikeState } from '../../src/bike/physics';
import { TUNING } from '../../src/bike/tuning';
import { createPilot, type Pilot } from '../../src/pilot';
import { stepEvents } from '../../src/audio/songs';
import { extent, placeProps } from '../../src/render/dressing';
import { clear } from '../../src/render/scenery';
import { CLOCK_R } from '../../src/render/newyear';

const T = bakeTrack(midnight);
const { gaps, ride } = createPilot(T);
const LINED_UP: Pilot = { airControl: true }; // a player lining up each landing

// Leave a Gap's lip at `speed` (Boosting, so speeds over topSpeed hold) and see how it ends.
const jump = (g: number, speed: number) => {
  const st = newState(T);
  Object.assign(st, { s: gaps[g][0] - 1, speed, boostT: speed > TUNING.topSpeed ? 99 : 0 });
  return ride(st, LINED_UP, s => s.respawns > 0 || (s.mode === 'track' && s.s > gaps[g][1] + 5)).at(-1)!;
};

describe('Midnight', () => {
  it('has 3 Gaps, a Loop, a Corkscrew, a Tunnel, a Boost pad, 3 Slick strips and 6 Checkpoints', () => {
    expect(gaps).toHaveLength(3);
    expect(T.up.filter((u, i) => u.y < -0.9 && (i === 0 || T.up[i - 1].y >= -0.9))).toHaveLength(2); // upside down twice
    expect(T.tunnels).toHaveLength(1);
    expect(T.pads).toHaveLength(1);
    expect(T.slicks).toHaveLength(3);
    expect(T.cpS).toHaveLength(6);
  });

  it('keeps every Slick strip off the Gaps, where they land, and the 60 m before a lip', () => {
    for (const { s, len } of T.slicks) for (const [a, b] of gaps) expect(s + len < a - 60 || s > b + 100, `strip at ${s}, Gap at ${a}`).toBe(true);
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
      expect(st.lastLap!).toBeGreaterThan(44);
      expect(st.lastLap!).toBeLessThan(62);
    });

  it('plays Auld Lang Syne', () => {
    const tune = (bar: number) => Array.from({ length: 16 }, (_, s) => stepEvents(midnight.song, bar * 16 + s))
      .flat().flatMap(n => (n.voice === 'tune' ? [n.midi] : []));
    expect([0, 1, 2, 3].flatMap(tune)).toEqual([65, 65, 65, 69, 67, 65, 67, 69, 65, 65, 69, 72, 74, 74]); // F F F A, G F G A, F F A C', D' (D')
    expect([4, 5, 6, 7].flatMap(tune)).toEqual([72, 69, 69, 65, 67, 65, 67, 69, 65, 62, 62, 60, 65, 74]);
    expect(tune(16)).toEqual(tune(0)); // loops
  });
});

describe('New Year dressing', () => {
  it('stands plenty of blocks, every one clear of the Track, and the giant clock in the middle too', () => {
    const props = placeProps(T), e = extent(T);
    expect(props.length).toBeGreaterThan(30);
    for (const p of props) expect(clear(T, p.x, p.z, p.r, T.minY - 2 + p.h)).toBe(true);
    expect(clear(T, e.x, e.z, CLOCK_R, Infinity)).toBe(true);
    for (const p of props) expect(Math.hypot(p.x - e.x, p.z - e.z)).toBeGreaterThan(CLOCK_R + p.r);
  });
});
